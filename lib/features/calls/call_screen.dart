import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:permission_handler/permission_handler.dart';

class CallScreen extends StatefulWidget {
  const CallScreen({
    required this.callId,
    required this.peerName,
    required this.callType,
    required this.isCaller,
    super.key,
  });

  final String callId;
  final String peerName;
  final String callType;
  final bool isCaller;

  @override
  State<CallScreen> createState() => _CallScreenState();
}

class _CallScreenState extends State<CallScreen> {
  final _db = FirebaseFirestore.instance;
  final _localRenderer = RTCVideoRenderer();
  final _remoteRenderer = RTCVideoRenderer();
  final _pendingSignals = <Map<String, dynamic>>[];
  final _pendingCandidates = <RTCIceCandidate>[];
  final _seenSignals = <String>{};

  RTCPeerConnection? _peer;
  MediaStream? _localStream;
  MediaStream? _remoteStream;
  StreamSubscription<DocumentSnapshot<Map<String, dynamic>>>? _callEvents;
  StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? _signalEvents;

  bool _mediaStarting = false;
  bool _mediaStarted = false;
  bool _remoteDescriptionSet = false;
  bool _offerCreated = false;
  bool _microphoneOn = true;
  bool _cameraOn = true;
  bool _leaving = false;
  bool _mediaDisposed = false;
  String _status = 'Waiting for the other person…';

  String get _uid => FirebaseAuth.instance.currentUser!.uid;
  DocumentReference<Map<String, dynamic>> get _callRef =>
      _db.collection('calls').doc(widget.callId);

  @override
  void initState() {
    super.initState();
    _connectToCall();
  }

  Future<void> _connectToCall() async {
    try {
      await _localRenderer.initialize();
      await _remoteRenderer.initialize();

      _callEvents = _callRef.snapshots().listen((snapshot) {
        if (!snapshot.exists) {
          _finishFromRemote();
          return;
        }
        final call = snapshot.data()!;
        final status = call['status'] as String? ?? '';
        if (status == 'rejected' || status == 'ended') {
          _finishFromRemote();
          return;
        }
        if (status == 'accepted' && !_mediaStarted && !_mediaStarting) {
          _startMedia();
        }
      }, onError: (_) {
        _showStatus('Call connection was interrupted.');
      });

      _signalEvents = _callRef.collection('signals').snapshots().listen((snapshot) {
        for (final change in snapshot.docChanges) {
          if (change.type != DocumentChangeType.added) continue;
          if (!_seenSignals.add(change.doc.id)) continue;
          final signal = change.doc.data();
          if (signal == null || signal['sender_id'] == _uid) continue;
          if (_peer == null) {
            _pendingSignals.add(signal);
          } else {
            _handleSignal(signal);
          }
        }
      }, onError: (_) {
        _showStatus('Call signalling is unavailable.');
      });
    } catch (_) {
      _showStatus('Could not initialise the call. Check your connection and permissions.');
    }
  }

  Future<void> _startMedia() async {
    if (_mediaStarting || _mediaStarted || _leaving) return;
    _mediaStarting = true;
    _showStatus('Requesting microphone and camera permission…');

    try {
      final explain = await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Allow call permissions?'),
          content: Text(
            widget.callType == 'video'
                ? 'Kakarot Chat needs your microphone and camera for this video call. '
                    'They are used only while the call is active.'
                : 'Kakarot Chat needs your microphone for this voice call. '
                    'It is used only while the call is active.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Cancel call'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('Continue'),
            ),
          ],
        ),
      );
      if (explain != true || !mounted) {
        await _endCall();
        return;
      }

      final microphone = await Permission.microphone.request();
      if (!microphone.isGranted) {
        _showStatus('Microphone permission was not granted.');
        await _endCall();
        return;
      }

      if (widget.callType == 'video') {
        final camera = await Permission.camera.request();
        if (!camera.isGranted) {
          _showStatus('Camera permission was not granted.');
          await _endCall();
          return;
        }
      }

      _showStatus('Connecting securely…');
      final media = await navigator.mediaDevices.getUserMedia({
        'audio': true,
        'video': widget.callType == 'video'
            ? {
                'facingMode': 'user',
                'width': {'ideal': 1280},
                'height': {'ideal': 720},
              }
            : false,
      });
      _localStream = media;
      _localRenderer.srcObject = widget.callType == 'video' ? media : null;

      final peer = await createPeerConnection({
        'sdpSemantics': 'unified-plan',
        'iceServers': [
          {'urls': ['stun:stun.l.google.com:19302']},
        ],
      });
      _peer = peer;

      for (final track in media.getTracks()) {
        await peer.addTrack(track, media);
      }

      peer.onIceCandidate = (candidate) {
        final value = candidate.candidate;
        if (value == null || value.isEmpty) return;
        _sendSignal(
          'candidate',
          candidate: value,
          sdpMid: candidate.sdpMid,
          sdpMLineIndex: candidate.sdpMLineIndex,
        );
      };

      peer.onTrack = (event) {
        if (event.streams.isNotEmpty) {
          _remoteStream = event.streams.first;
          _remoteRenderer.srcObject = _remoteStream;
          if (mounted) setState(() {});
        }
      };

      _mediaStarted = true;
      _mediaStarting = false;
      _showStatus('Waiting for the other person…');

      final queuedSignals = List<Map<String, dynamic>>.from(_pendingSignals);
      _pendingSignals.clear();
      for (final signal in queuedSignals) {
        await _handleSignal(signal);
      }

      if (widget.isCaller && !_offerCreated && !_leaving) {
        await _createOffer();
      }
    } catch (_) {
      _mediaStarting = false;
      _showStatus('Could not start the call. Check microphone and camera permissions.');
      await _endCall();
    } finally {
      _mediaStarting = false;
    }
  }

  Future<void> _createOffer() async {
    final peer = _peer;
    if (peer == null || _offerCreated || _leaving) return;
    _offerCreated = true;
    final offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    await _sendSignal('offer', sdp: offer.sdp, sdpType: offer.type);
    _showStatus('Calling…');
  }

  Future<void> _handleSignal(Map<String, dynamic> signal) async {
    final peer = _peer;
    if (peer == null || _leaving) {
      _pendingSignals.add(signal);
      return;
    }

    final kind = signal['kind'] as String? ?? '';
    if (kind == 'offer' && !widget.isCaller) {
      final sdp = signal['sdp'] as String?;
      if (sdp == null || sdp.isEmpty || _remoteDescriptionSet) return;
      await peer.setRemoteDescription(
        RTCSessionDescription(sdp, signal['sdp_type'] as String? ?? 'offer'),
      );
      _remoteDescriptionSet = true;
      await _applyPendingCandidates();
      final answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await _sendSignal('answer', sdp: answer.sdp, sdpType: answer.type);
      _showStatus('Connecting…');
      return;
    }

    if (kind == 'answer' && widget.isCaller) {
      final sdp = signal['sdp'] as String?;
      if (sdp == null || sdp.isEmpty || _remoteDescriptionSet) return;
      await peer.setRemoteDescription(
        RTCSessionDescription(sdp, signal['sdp_type'] as String? ?? 'answer'),
      );
      _remoteDescriptionSet = true;
      await _applyPendingCandidates();
      _showStatus('Connecting…');
      return;
    }

    if (kind == 'candidate') {
      final candidateValue = signal['candidate'] as String?;
      if (candidateValue == null || candidateValue.isEmpty) return;
      final index = (signal['sdp_mline_index'] as num?)?.toInt();
      final candidate = RTCIceCandidate(
        candidateValue,
        signal['sdp_mid'] as String?,
        index,
      );
      if (!_remoteDescriptionSet) {
        _pendingCandidates.add(candidate);
      } else {
        await peer.addCandidate(candidate);
      }
    }
  }

  Future<void> _applyPendingCandidates() async {
    final peer = _peer;
    if (peer == null || !_remoteDescriptionSet) return;
    final pending = List<RTCIceCandidate>.from(_pendingCandidates);
    _pendingCandidates.clear();
    for (final candidate in pending) {
      await peer.addCandidate(candidate);
    }
  }

  Future<void> _sendSignal(
    String kind, {
    String? sdp,
    String? sdpType,
    String? candidate,
    String? sdpMid,
    int? sdpMLineIndex,
  }) async {
    await _callRef.collection('signals').add({
      'sender_id': _uid,
      'kind': kind,
      if (sdp != null) 'sdp': sdp,
      if (sdpType != null) 'sdp_type': sdpType,
      if (candidate != null) 'candidate': candidate,
      if (sdpMid != null) 'sdp_mid': sdpMid,
      if (sdpMLineIndex != null) 'sdp_mline_index': sdpMLineIndex,
      'created_at': FieldValue.serverTimestamp(),
    });
  }

  Future<void> _toggleMicrophone() async {
    final tracks = _localStream?.getAudioTracks() ?? [];
    if (tracks.isEmpty) return;
    final enabled = !_microphoneOn;
    for (final track in tracks) {
      track.enabled = enabled;
    }
    if (mounted) setState(() => _microphoneOn = enabled);
  }

  Future<void> _toggleCamera() async {
    final tracks = _localStream?.getVideoTracks() ?? [];
    if (tracks.isEmpty) return;
    final enabled = !_cameraOn;
    for (final track in tracks) {
      track.enabled = enabled;
    }
    if (mounted) setState(() => _cameraOn = enabled);
  }

  Future<void> _deleteCallSignals() async {
    try {
      final snapshot = await _callRef.collection('signals').get();
      if (snapshot.docs.isEmpty) return;
      final batch = _db.batch();
      for (final document in snapshot.docs) {
        batch.delete(document.reference);
      }
      await batch.commit();
    } catch (_) {
      // Signal cleanup is best-effort; access remains limited to call participants.
    }
  }

  Future<void> _endCall() async {
    if (_leaving) return;
    _leaving = true;
    try {
      await _callRef.update({
        'status': 'ended',
        'updated_by': _uid,
        'updated_at': FieldValue.serverTimestamp(),
      });
    } catch (_) {
      // The remote party still sees the connection close if Firestore is offline.
    }
    await _deleteCallSignals();
    await _disposeMedia();
    if (mounted) Navigator.of(context).pop();
  }

  Future<void> _finishFromRemote() async {
    if (_leaving) return;
    _leaving = true;
    await _deleteCallSignals();
    await _disposeMedia();
    if (mounted) Navigator.of(context).pop();
  }

  Future<void> _disposeMedia() async {
    if (_mediaDisposed) return;
    _mediaDisposed = true;
    try {
      await _signalEvents?.cancel();
      await _callEvents?.cancel();
      final peer = _peer;
      _peer = null;
      if (peer != null) {
        await peer.close();
        await peer.dispose();
      }
      final local = _localStream;
      _localStream = null;
      if (local != null) {
        for (final track in local.getTracks()) {
          await track.stop();
        }
        await local.dispose();
      }
      final remote = _remoteStream;
      _remoteStream = null;
      if (remote != null) {
        for (final track in remote.getTracks()) {
          await track.stop();
        }
        await remote.dispose();
      }
      _localRenderer.srcObject = null;
      _remoteRenderer.srcObject = null;
      await _localRenderer.dispose();
      await _remoteRenderer.dispose();
    } catch (_) {
      // Media resources are best-effort disposed when the call ends.
    }
  }

  void _showStatus(String value) {
    if (mounted) setState(() => _status = value);
  }

  @override
  void dispose() {
    _callEvents?.cancel();
    _signalEvents?.cancel();
    unawaited(_disposeMedia());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isVideo = widget.callType == 'video';
    final remoteHasVideo = _remoteRenderer.srcObject != null;
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        title: Text(widget.peerName),
        backgroundColor: Colors.black,
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (isVideo && remoteHasVideo)
                    RTCVideoView(_remoteRenderer)
                  else
                    Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          CircleAvatar(
                            radius: 48,
                            backgroundColor: const Color(0xFF1B3A8A),
                            child: Text(
                              widget.peerName.isEmpty ? '?' : widget.peerName[0].toUpperCase(),
                              style: const TextStyle(fontSize: 40),
                            ),
                          ),
                          const SizedBox(height: 20),
                          Text(
                            widget.peerName,
                            style: const TextStyle(color: Colors.white, fontSize: 22),
                          ),
                          const SizedBox(height: 8),
                          Text(_status, style: const TextStyle(color: Colors.white70)),
                        ],
                      ),
                    ),
                  if (isVideo && _localRenderer.srcObject != null)
                    Positioned(
                      right: 14,
                      top: 14,
                      width: 112,
                      height: 160,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: RTCVideoView(_localRenderer, mirror: true),
                      ),
                    ),
                  if (isVideo && remoteHasVideo)
                    Positioned(
                      left: 14,
                      bottom: 14,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: Colors.black54,
                          borderRadius: BorderRadius.circular(18),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                          child: Text(_status, style: const TextStyle(color: Colors.white)),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 16, 18, 28),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  _control(
                    icon: _microphoneOn ? Icons.mic : Icons.mic_off,
                    label: _microphoneOn ? 'Mute' : 'Unmute',
                    onPressed: _toggleMicrophone,
                  ),
                  if (isVideo)
                    _control(
                      icon: _cameraOn ? Icons.videocam : Icons.videocam_off,
                      label: _cameraOn ? 'Camera off' : 'Camera on',
                      onPressed: _toggleCamera,
                    ),
                  _control(
                    icon: Icons.call_end,
                    label: 'End',
                    onPressed: _endCall,
                    danger: true,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _control({
    required IconData icon,
    required String label,
    required Future<void> Function() onPressed,
    bool danger = false,
  }) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconButton.filled(
          style: IconButton.styleFrom(
            backgroundColor: danger ? Colors.red : const Color(0xFF26334F),
            foregroundColor: Colors.white,
            fixedSize: const Size(58, 58),
          ),
          onPressed: onPressed,
          icon: Icon(icon),
        ),
        const SizedBox(height: 6),
        Text(label, style: const TextStyle(color: Colors.white70)),
      ],
    );
  }
}
