import 'dart:async';
import 'dart:io';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';

import '../calls/call_screen.dart';

const int _maxFileBytes = 5 * 1024 * 1024 * 1024;

class ChatConversationScreen extends StatefulWidget {
  const ChatConversationScreen({
    required this.chatId,
    required this.otherProfile,
    super.key,
  });

  final String chatId;
  final Map<String, dynamic> otherProfile;

  @override
  State<ChatConversationScreen> createState() => _ChatConversationScreenState();
}

class _ChatConversationScreenState extends State<ChatConversationScreen> {
  final _text = TextEditingController();
  final _scroll = ScrollController();
  final _db = FirebaseFirestore.instance;
  final _storage = FirebaseStorage.instance;
  UploadTask? _uploadTask;
  StreamSubscription<TaskSnapshot>? _uploadEvents;
  StreamSubscription<TaskSnapshot>? _downloadEvents;
  double _uploadProgress = 0;
  double _downloadProgress = 0;
  String? _uploadName;
  String? _downloadingMessageId;
  bool _chatReady = false;
  bool _sendingText = false;
  String? _error;
  final Map<String, File> _temporaryCopies = {};

  String get _uid => FirebaseAuth.instance.currentUser!.uid;
  String get _otherUid => widget.otherProfile['user_id'] as String;
  DocumentReference<Map<String, dynamic>> get _chatRef =>
      _db.collection('chats').doc(widget.chatId);

  @override
  void initState() {
    super.initState();
    _prepareChat();
  }

  Future<void> _prepareChat() async {
    try {
      final existing = await _chatRef.get();
      if (!existing.exists) {
        final participants = <String>[_uid, _otherUid]..sort();
        await _chatRef.set({
          'chat_id': widget.chatId,
          'participants': participants,
          'created_at': FieldValue.serverTimestamp(),
          'last_message_at': FieldValue.serverTimestamp(),
          'last_message_text': '',
        });
      }
      if (mounted) setState(() => _chatReady = true);
    } catch (_) {
      if (mounted) {
        setState(() {
          _error = 'Could not open this conversation. Check your connection and try again.';
        });
      }
    }
  }

  Future<void> _cleanupTemporaryCopies() async {
    for (final file in _temporaryCopies.values) {
      try {
        if (await file.exists()) await file.delete();
      } catch (_) {
        // The operating system may already have cleared temporary cache files.
      }
    }
    _temporaryCopies.clear();
  }

  @override
  void dispose() {
    _uploadEvents?.cancel();
    _downloadEvents?.cancel();
    unawaited(_cleanupTemporaryCopies());
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _sendText() async {
    final value = _text.text.trim();
    if (value.isEmpty || !_chatReady || _sendingText) return;
    setState(() => _sendingText = true);
    try {
      final messageRef = _db.collection('messages').doc();
      final now = FieldValue.serverTimestamp();
      await messageRef.set({
        'message_id': messageRef.id,
        'chat_id': widget.chatId,
        'sender_id': _uid,
        'receiver_id': _otherUid,
        'text': value,
        'attachment_url': '',
        'sent_at': now,
        'delivered_at': null,
        'read_at': null,
        'deleted_for': <String>[],
      });
      await _chatRef.update({
        'last_message_at': now,
        'last_message_text': value.substring(0, value.length > 200 ? 200 : value.length),
      });
      _text.clear();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Message not sent. Please try again.')),
        );
      }
    } finally {
      if (mounted) setState(() => _sendingText = false);
    }
  }

  Future<void> _startCall(String callType) async {
    if (!_chatReady) return;
    try {
      final callRef = _db.collection('calls').doc();
      final callerName = FirebaseAuth.instance.currentUser?.displayName ?? 'Kakarot user';
      final receiverName = widget.otherProfile['username'] as String? ?? 'Kakarot user';
      await callRef.set({
        'call_id': callRef.id,
        'chat_id': widget.chatId,
        'caller_id': _uid,
        'callee_id': _otherUid,
        'caller_name': callerName,
        'callee_name': receiverName,
        'participants': <String>[_uid, _otherUid],
        'call_type': callType,
        'status': 'ringing',
        'created_at': FieldValue.serverTimestamp(),
        'updated_at': FieldValue.serverTimestamp(),
      });
      if (!mounted) return;
      await Navigator.of(context).push(MaterialPageRoute<void>(
        builder: (_) => CallScreen(
          callId: callRef.id,
          peerName: receiverName,
          callType: callType,
          isCaller: true,
        ),
      ));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not start the call. Please try again.')),
        );
      }
    }
  }

  Future<void> _pickAndUploadFile() async {
    if (!_chatReady || _uploadTask != null) return;
    try {
      final selection = await FilePicker.pickFiles(allowMultiple: false, withData: false);
      if (!mounted) return;
      if (selection == null || selection.files.isEmpty) return;
      final selected = selection.files.single;
      final filePath = selected.path;
      if (filePath == null || filePath.isEmpty) {
        _showMessage('This file provider did not give Kakarot Chat a readable file.');
        return;
      }
      if (selected.size <= 0) {
        _showMessage('The selected file is empty.');
        return;
      }
      if (selected.size > _maxFileBytes) {
        _showMessage('The maximum file size is 5 GB.');
        return;
      }
      final extension = (selected.extension ?? '').toLowerCase();
      const blocked = {
        'apk', 'exe', 'msi', 'bat', 'cmd', 'com', 'js', 'mjs', 'html',
        'htm', 'jar', 'sh', 'ps1', 'vbs', 'dmg', 'scr',
      };
      if (blocked.contains(extension)) {
        _showMessage('This file type cannot be shared.');
        return;
      }

      final approved = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Upload file to cloud?'),
          content: Text(
            '${selected.name}\n${_formatBytes(selected.size)}\n\n'
            'The file will be stored in your private chat storage. '
            'The other person must choose to accept it before downloading.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('Upload'),
            ),
          ],
        ),
      );
      if (approved != true || !mounted) return;

      final file = File(filePath);
      final messageRef = _db.collection('messages').doc();
      final safeName = selected.name.replaceAll(RegExp(r'[^a-zA-Z0-9._() -]'), '_');
      final objectPath = 'chat_uploads/${widget.chatId}/$_uid/${messageRef.id}_$safeName';
      final contentType = _contentType(extension);
      final task = _storage.ref(objectPath).putFile(
        file,
        SettableMetadata(
          contentType: contentType,
          customMetadata: {
            'chatId': widget.chatId,
            'senderUid': _uid,
            'messageId': messageRef.id,
          },
        ),
      );

      setState(() {
        _uploadTask = task;
        _uploadName = selected.name;
        _uploadProgress = 0;
      });
      _uploadEvents = task.snapshotEvents.listen((snapshot) {
        if (!mounted) return;
        setState(() {
          _uploadProgress = snapshot.totalBytes == 0
              ? 0
              : snapshot.bytesTransferred / snapshot.totalBytes;
        });
      });

      await task;
      final now = FieldValue.serverTimestamp();
      await messageRef.set({
        'message_id': messageRef.id,
        'chat_id': widget.chatId,
        'sender_id': _uid,
        'receiver_id': _otherUid,
        'text': 'File: $safeName',
        'attachment_url': '',
        'attachment_path': objectPath,
        'attachment_name': safeName,
        'attachment_type': contentType,
        'attachment_size': selected.size,
        'sent_at': now,
        'delivered_at': null,
        'read_at': null,
        'deleted_for': <String>[],
      });
      await _chatRef.update({
        'last_message_at': now,
        'last_message_text': 'File: $safeName',
      });
      _showMessage('File uploaded to cloud. It has not been saved to the receiver’s phone.');
    } on FirebaseException catch (error) {
      _showMessage(error.code == 'unauthorized'
          ? 'Upload blocked by storage rules. Ask the project owner to deploy the updated rules.'
          : 'File upload failed (${error.code}). Check your connection and available cloud storage.');
    } catch (_) {
      _showMessage('Could not upload this file. Please try again.');
    } finally {
      await _uploadEvents?.cancel();
      _uploadEvents = null;
      if (mounted) {
        setState(() {
          _uploadTask = null;
          _uploadName = null;
          _uploadProgress = 0;
        });
      }
    }
  }

  Future<void> _downloadAfterConsent(
    QueryDocumentSnapshot<Map<String, dynamic>> message,
    Map<String, dynamic> data,
  ) async {
    final path = data['attachment_path'] as String?;
    final name = data['attachment_name'] as String? ?? 'shared-file';
    if (path == null || path.isEmpty) {
      _showMessage('This attachment does not have a cloud storage path.');
      return;
    }

    final existing = _temporaryCopies[message.id];
    if (existing != null && await existing.exists()) {
      if (!mounted) return;
      await OpenFilex.open(existing.path);
      return;
    }
    if (!mounted) return;

    final approved = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Accept this file?'),
        content: Text(
          '$name\n${_formatBytes((data['attachment_size'] as num?)?.toInt() ?? 0)}\n\n'
          'Nothing is downloaded until you accept. The temporary copy will stay inside '
          'Kakarot Chat’s private app storage, not Gallery or Downloads.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Not now'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Accept and open'),
          ),
        ],
      ),
    );
    if (approved != true || !mounted) return;

    setState(() {
      _downloadingMessageId = message.id;
      _downloadProgress = 0;
    });
    try {
      final directory = await getTemporaryDirectory();
      final safeName = name.replaceAll(RegExp(r'[^a-zA-Z0-9._() -]'), '_');
      final target = File(
        '${directory.path}/kakarot_${message.id}_$safeName',
      );
      final task = _storage.ref(path).writeToFile(target);
      _downloadEvents = task.snapshotEvents.listen((snapshot) {
        if (!mounted) return;
        setState(() {
          _downloadProgress = snapshot.totalBytes == 0
              ? 0
              : snapshot.bytesTransferred / snapshot.totalBytes;
        });
      });
      await task;
      _temporaryCopies[message.id] = target;
      if (mounted) setState(() {});
      await OpenFilex.open(target.path);
    } on FirebaseException catch (error) {
      _showMessage('Download failed (${error.code}). The file may have been removed or access may be denied.');
    } catch (_) {
      _showMessage('Could not download this file. Check that your phone has enough temporary storage.');
    } finally {
      await _downloadEvents?.cancel();
      _downloadEvents = null;
      if (mounted) {
        setState(() {
          _downloadingMessageId = null;
          _downloadProgress = 0;
        });
      }
    }
  }

  Future<void> _removeTemporaryCopy(String messageId) async {
    final file = _temporaryCopies.remove(messageId);
    if (file != null) {
      try {
        if (await file.exists()) await file.delete();
      } catch (_) {
        // The Android system may already have cleared its temporary cache.
      }
      if (mounted) setState(() {});
    }
  }

  Future<void> _pauseUpload() async {
    final task = _uploadTask;
    if (task != null) await task.pause();
  }

  Future<void> _resumeUpload() async {
    final task = _uploadTask;
    if (task != null) await task.resume();
  }

  Future<void> _cancelUpload() async {
    final task = _uploadTask;
    if (task != null) await task.cancel();
  }

  void _showMessage(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  String _contentType(String extension) {
    const types = <String, String>{
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'webp': 'image/webp',
      'mp4': 'video/mp4',
      'mov': 'video/quicktime',
      'mp3': 'audio/mpeg',
      'm4a': 'audio/mp4',
      'wav': 'audio/wav',
      'pdf': 'application/pdf',
      'txt': 'text/plain',
      'zip': 'application/zip',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'xls': 'application/vnd.ms-excel',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'ppt': 'application/vnd.ms-powerpoint',
      'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    };
    return types[extension] ?? 'application/octet-stream';
  }

  String _formatBytes(int bytes) {
    if (bytes >= 1024 * 1024 * 1024) {
      return '${(bytes / (1024 * 1024 * 1024)).toStringAsFixed(2)} GB';
    }
    if (bytes >= 1024 * 1024) {
      return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
    }
    if (bytes >= 1024) return '${(bytes / 1024).toStringAsFixed(1)} KB';
    return '$bytes B';
  }

  DateTime _dateOf(dynamic value) {
    if (value is Timestamp) return value.toDate();
    return DateTime.fromMillisecondsSinceEpoch(0);
  }

  String _timeOf(dynamic value) {
    final date = _dateOf(value);
    if (date.millisecondsSinceEpoch == 0) return '';
    return TimeOfDay.fromDateTime(date).format(context);
  }

  @override
  Widget build(BuildContext context) {
    final otherName = widget.otherProfile['username'] as String? ?? 'Kakarot user';
    return Scaffold(
      appBar: AppBar(
        title: Text(otherName),
        actions: [
          IconButton(
            tooltip: 'Voice call',
            onPressed: _chatReady ? () => _startCall('voice') : null,
            icon: const Icon(Icons.call),
          ),
          IconButton(
            tooltip: 'Video call',
            onPressed: _chatReady ? () => _startCall('video') : null,
            icon: const Icon(Icons.videocam),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            if (_error != null)
              Padding(
                padding: const EdgeInsets.all(12),
                child: Text(_error!, style: const TextStyle(color: Colors.redAccent)),
              ),
            if (_uploadTask != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
                child: Column(
                  children: [
                    Row(
                      children: [
                        Expanded(child: Text('Uploading ${_uploadName ?? 'file'}')),
                        Text('${(_uploadProgress * 100).toStringAsFixed(0)}%'),
                        IconButton(
                          tooltip: 'Pause upload',
                          onPressed: _pauseUpload,
                          icon: const Icon(Icons.pause),
                        ),
                        IconButton(
                          tooltip: 'Resume upload',
                          onPressed: _resumeUpload,
                          icon: const Icon(Icons.play_arrow),
                        ),
                        IconButton(
                          tooltip: 'Cancel upload',
                          onPressed: _cancelUpload,
                          icon: const Icon(Icons.close),
                        ),
                      ],
                    ),
                    LinearProgressIndicator(value: _uploadProgress),
                  ],
                ),
              ),
            Expanded(
              child: !_chatReady
                  ? const Center(child: CircularProgressIndicator())
                  : StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
                      stream: _db
                          .collection('messages')
                          .where('chat_id', isEqualTo: widget.chatId)
                          .limit(300)
                          .snapshots(),
                      builder: (context, snapshot) {
                        if (snapshot.hasError) {
                          return const Center(child: Text('Could not load messages.'));
                        }
                        if (!snapshot.hasData) {
                          return const Center(child: CircularProgressIndicator());
                        }
                        final messages = snapshot.data!.docs
                            .where((doc) {
                              final deletedFor = doc.data()['deleted_for'];
                              return deletedFor is! List || !deletedFor.contains(_uid);
                            })
                            .toList()
                          ..sort((a, b) => _dateOf(a.data()['sent_at'])
                              .compareTo(_dateOf(b.data()['sent_at'])));
                        if (messages.isEmpty) {
                          return const Center(
                            child: Text('Say hello to start this conversation.'),
                          );
                        }
                        return ListView.builder(
                          controller: _scroll,
                          reverse: true,
                          padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
                          itemCount: messages.length,
                          itemBuilder: (context, index) {
                            final message = messages[messages.length - 1 - index];
                            final data = message.data();
                            if (data['receiver_id'] == _uid && data['read_at'] == null) {
                              message.reference.update({
                                'delivered_at': FieldValue.serverTimestamp(),
                                'read_at': FieldValue.serverTimestamp(),
                              }).catchError((_) {});
                            }
                            return _messageBubble(message, data);
                          },
                        );
                      },
                    ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 6, 10, 10),
              child: Row(
                children: [
                  IconButton(
                    tooltip: 'Share a file (up to 5 GB)',
                    onPressed: _chatReady && _uploadTask == null ? _pickAndUploadFile : null,
                    icon: const Icon(Icons.attach_file),
                  ),
                  Expanded(
                    child: TextField(
                      controller: _text,
                      minLines: 1,
                      maxLines: 4,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _sendText(),
                      decoration: const InputDecoration(
                        hintText: 'Type a message',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    tooltip: 'Send message',
                    onPressed: _chatReady && !_sendingText ? _sendText : null,
                    icon: const Icon(Icons.send),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _messageBubble(
    QueryDocumentSnapshot<Map<String, dynamic>> message,
    Map<String, dynamic> data,
  ) {
    final mine = data['sender_id'] == _uid;
    final attachmentPath = data['attachment_path'] as String?;
    final attachmentName = data['attachment_name'] as String? ?? 'Shared file';
    final attachmentSize = (data['attachment_size'] as num?)?.toInt() ?? 0;
    final localCopy = _temporaryCopies[message.id];
    final isDownloading = _downloadingMessageId == message.id;

    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * .82),
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: mine ? const Color(0xFF1B3A8A) : const Color(0xFF111A3A),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (attachmentPath != null && attachmentPath.isNotEmpty) ...[
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.insert_drive_file, size: 28),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(attachmentName, maxLines: 2, overflow: TextOverflow.ellipsis),
                        Text(_formatBytes(attachmentSize),
                            style: Theme.of(context).textTheme.bodySmall),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              if (isDownloading)
                Column(
                  children: [
                    LinearProgressIndicator(value: _downloadProgress),
                    const SizedBox(height: 4),
                    Text('${(_downloadProgress * 100).toStringAsFixed(0)}%'),
                  ],
                )
              else if (localCopy != null)
                Wrap(
                  spacing: 8,
                  children: [
                    TextButton.icon(
                      onPressed: () => OpenFilex.open(localCopy.path),
                      icon: const Icon(Icons.open_in_new),
                      label: const Text('Open temporary copy'),
                    ),
                    TextButton.icon(
                      onPressed: () => _removeTemporaryCopy(message.id),
                      icon: const Icon(Icons.delete_outline),
                      label: const Text('Delete copy'),
                    ),
                  ],
                )
              else
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: () => _downloadAfterConsent(message, data),
                    icon: const Icon(Icons.download),
                    label: const Text('Accept and download'),
                  ),
                ),
            ] else
              Text(data['text'] as String? ?? ''),
            const SizedBox(height: 3),
            Align(
              alignment: Alignment.bottomRight,
              child: Text(
                _timeOf(data['sent_at']),
                style: Theme.of(context).textTheme.labelSmall?.copyWith(color: Colors.white70),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
