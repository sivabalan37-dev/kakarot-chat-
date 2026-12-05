import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../services/google_auth_service.dart';
import '../../services/profile_service.dart';
import '../calls/call_screen.dart';
import '../chat/conversation_screen.dart';
import '../../widgets/kakarot_brand.dart';

class ChatHomeScreen extends StatefulWidget {
  const ChatHomeScreen({super.key});

  @override
  State<ChatHomeScreen> createState() => _ChatHomeScreenState();
}

class _ChatHomeScreenState extends State<ChatHomeScreen> {
  final _search = TextEditingController();
  final _profiles = ProfileService();
  Timer? _debounce;
  StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? _incomingCalls;
  final Set<String> _handledCalls = {};
  bool _loading = false;
  String? _error;
  List<Map<String, dynamic>> _results = [];

  String get _uid => FirebaseAuth.instance.currentUser!.uid;

  @override
  void initState() {
    super.initState();
    _watchIncomingCalls();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _incomingCalls?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _watchIncomingCalls() {
    _incomingCalls = FirebaseFirestore.instance
        .collection('calls')
        .where('callee_id', isEqualTo: _uid)
        .snapshots()
        .listen((snapshot) {
      for (final doc in snapshot.docs) {
        final data = doc.data();
        if (data['status'] != 'ringing' || _handledCalls.contains(doc.id)) continue;
        _handledCalls.add(doc.id);
        _showIncomingCall(doc, data);
      }
    });
  }

  Future<void> _showIncomingCall(
    QueryDocumentSnapshot<Map<String, dynamic>> call,
    Map<String, dynamic> data,
  ) async {
    if (!mounted) return;
    final callerId = data['caller_id'] as String? ?? '';
    var callerName = data['caller_name'] as String? ?? 'Kakarot user';
    try {
      final profile = await FirebaseFirestore.instance.collection('profiles').doc(callerId).get();
      callerName = profile.data()?['username'] as String? ?? callerName;
    } catch (_) {
      // The call can still be answered if the public profile lookup is unavailable.
    }
    if (!mounted) return;

    final isVideo = data['call_type'] == 'video';
    final action = await showDialog<String>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
        title: Text(isVideo ? 'Incoming video call' : 'Incoming voice call'),
        content: Text('$callerName is calling you.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, 'decline'),
            child: const Text('Decline'),
          ),
          FilledButton.icon(
            onPressed: () => Navigator.pop(dialogContext, 'accept'),
            icon: Icon(isVideo ? Icons.videocam : Icons.call),
            label: const Text('Accept'),
          ),
        ],
      ),
    );

    if (!mounted) return;
    try {
      if (action == 'accept') {
        await call.reference.update({
          'status': 'accepted',
          'updated_by': _uid,
          'updated_at': FieldValue.serverTimestamp(),
        });
        if (!mounted) return;
        await Navigator.of(context).push(MaterialPageRoute<void>(
          builder: (_) => CallScreen(
            callId: call.id,
            peerName: callerName,
            callType: isVideo ? 'video' : 'voice',
            isCaller: false,
          ),
        ));
      } else if (action == 'decline') {
        await call.reference.update({
          'status': 'rejected',
          'updated_by': _uid,
          'updated_at': FieldValue.serverTimestamp(),
        });
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not update the incoming call. Please try again.')),
        );
      }
    }
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    if (value.trim().length < 2) {
      setState(() {
        _loading = false;
        _error = null;
        _results = [];
      });
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 350), () => _searchUsers(value));
  }

  Future<void> _searchUsers(String value) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await _profiles.searchUsers(value);
      if (!mounted || value.trim() != _search.text.trim()) return;
      setState(() {
        _results = results;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Search is temporarily unavailable. Please try again.';
      });
    }
  }

  Future<void> _openConversation(Map<String, dynamic> profile) async {
    final otherUid = profile['user_id'] as String?;
    if (otherUid == null || otherUid.isEmpty || otherUid == _uid) return;
    final participants = <String>[_uid, otherUid]..sort();
    final chatId = participants.join('_');
    await Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => ChatConversationScreen(
        chatId: chatId,
        otherProfile: profile,
      ),
    ));
  }

  DateTime _dateOf(dynamic value) {
    if (value is Timestamp) return value.toDate();
    return DateTime.fromMillisecondsSinceEpoch(0);
  }

  @override
  Widget build(BuildContext context) {
    final user = FirebaseAuth.instance.currentUser;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Kakarot Chat'),
        actions: [
          IconButton(
            tooltip: 'Sign out',
            onPressed: GoogleAuthService.instance.signOut,
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            const Center(child: KakarotBrand(size: 76)),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 8, 18, 10),
              child: Text(
                'Welcome, ${user?.displayName ?? 'Kakarot user'}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: TextField(
                controller: _search,
                onChanged: _onSearchChanged,
                autocorrect: false,
                decoration: InputDecoration(
                  hintText: 'Search by username or full email',
                  prefixIcon: const Icon(Icons.search),
                  suffixIcon: _search.text.isEmpty
                      ? null
                      : IconButton(
                          tooltip: 'Clear search',
                          onPressed: () {
                            _search.clear();
                            _onSearchChanged('');
                          },
                          icon: const Icon(Icons.clear),
                        ),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                ),
              ),
            ),
            if (_loading)
              const Padding(
                padding: EdgeInsets.all(18),
                child: CircularProgressIndicator(),
              ),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.all(12),
                child: Text(_error!, textAlign: TextAlign.center),
              ),
            Expanded(
              child: _search.text.trim().length >= 2
                  ? _buildSearchResults()
                  : _buildChatList(),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSearchResults() {
    if (_loading) return const SizedBox.shrink();
    if (_error != null) return const SizedBox.shrink();
    if (_results.isEmpty) {
      return const Center(child: Text('No users found.'));
    }
    return ListView.builder(
      padding: const EdgeInsets.symmetric(horizontal: 10),
      itemCount: _results.length,
      itemBuilder: (context, index) {
        final profile = _results[index];
        final photo = profile['profile_photo'] as String? ?? '';
        final name = profile['username'] as String? ?? 'Kakarot user';
        return ListTile(
          leading: CircleAvatar(
            backgroundImage: photo.isEmpty ? null : NetworkImage(photo),
            child: photo.isEmpty ? const Icon(Icons.person) : null,
          ),
          title: Text(name),
          subtitle: Text(profile['status'] == 'online' ? 'Online' : 'Offline'),
          onTap: () => _openConversation(profile),
        );
      },
    );
  }

  Widget _buildChatList() {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: FirebaseFirestore.instance
          .collection('chats')
          .where('participants', arrayContains: _uid)
          .snapshots(),
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return const Center(child: Text('Could not load your chats.'));
        }
        if (!snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final chats = snapshot.data!.docs.toList()
          ..sort((a, b) => _dateOf(b.data()['last_message_at'])
              .compareTo(_dateOf(a.data()['last_message_at'])));
        if (chats.isEmpty) {
          return const Center(
            child: Padding(
              padding: EdgeInsets.all(28),
              child: Text(
                'No chats yet. Search for a friend by username or full email to start a conversation.',
                textAlign: TextAlign.center,
              ),
            ),
          );
        }
        return ListView.builder(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          itemCount: chats.length,
          itemBuilder: (context, index) {
            final chat = chats[index].data();
            final participants = (chat['participants'] as List<dynamic>? ?? [])
                .whereType<String>()
                .toList();
            final otherIds = participants.where((id) => id != _uid).toList();
            final otherId = otherIds.isEmpty ? null : otherIds.first;
            if (otherId == null) return const SizedBox.shrink();
            return FutureBuilder<DocumentSnapshot<Map<String, dynamic>>>(
              future: FirebaseFirestore.instance.collection('profiles').doc(otherId).get(),
              builder: (context, profileSnapshot) {
                final profile = profileSnapshot.data?.data();
                final photo = profile?['profile_photo'] as String? ?? '';
                final name = profile?['username'] as String? ?? 'Kakarot user';
                final preview = chat['last_message_text'] as String? ?? '';
                return ListTile(
                  leading: CircleAvatar(
                    backgroundImage: photo.isEmpty ? null : NetworkImage(photo),
                    child: photo.isEmpty ? const Icon(Icons.person) : null,
                  ),
                  title: Text(name),
                  subtitle: Text(preview, maxLines: 1, overflow: TextOverflow.ellipsis),
                  onTap: () => _openConversation({
                    'user_id': otherId,
                    'username': name,
                    'profile_photo': photo,
                    'status': profile?['status'] ?? 'offline',
                  }),
                );
              },
            );
          },
        );
      },
    );
  }
}
