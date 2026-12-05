import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../services/google_auth_service.dart';
import '../../services/profile_service.dart';
import '../home/chat_home_screen.dart';
import '../onboarding/profile_setup_screen.dart';
import 'sign_in_screen.dart';

class AuthGate extends StatefulWidget {
  const AuthGate({super.key});

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  int _profileAttempt = 0;

  Future<DocumentSnapshot<Map<String, dynamic>>> _loadProfile(String uid) async {
    // Restore legacy web-app profiles for existing Firebase users before
    // deciding whether onboarding is needed.
    await ProfileService().ensureLegacyProfile();
    return FirebaseFirestore.instance.collection('profiles').doc(uid).get();
  }

  String _diagnosticFor(Object? error) {
    if (error is FirebaseFunctionsException) {
      return 'Profile service error: ${error.code}';
    }
    if (error is FirebaseException) {
      return 'Firebase error: ${error.code}';
    }
    return 'Unexpected profile loading error.';
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: FirebaseAuth.instance.authStateChanges(),
      builder: (context, authSnapshot) {
        if (authSnapshot.connectionState == ConnectionState.waiting) {
          return const _LoadingScreen();
        }

        final user = authSnapshot.data;
        if (user == null) return const SignInScreen();

        return FutureBuilder<DocumentSnapshot<Map<String, dynamic>>>(
          key: ValueKey<String>('${user.uid}:$_profileAttempt'),
          future: _loadProfile(user.uid),
          builder: (context, profileSnapshot) {
            if (profileSnapshot.connectionState == ConnectionState.waiting) {
              return const _LoadingScreen();
            }
            if (profileSnapshot.hasError) {
              return _ProfileLoadError(
                diagnostic: _diagnosticFor(profileSnapshot.error),
                onRetry: () => setState(() => _profileAttempt++),
                onSignOut: GoogleAuthService.instance.signOut,
              );
            }

            final data = profileSnapshot.data?.data();
            final username = data?['username'];
            final usernameLower = data?['username_lower'];
            final profileReady = profileSnapshot.data?.exists == true &&
                username is String &&
                username.trim().isNotEmpty &&
                usernameLower is String &&
                usernameLower.trim().isNotEmpty &&
                data?['hasPassword'] == true;

            if (profileReady) return const ChatHomeScreen();
            return ProfileSetupScreen(user: user);
          },
        );
      },
    );
  }
}

class _LoadingScreen extends StatelessWidget {
  const _LoadingScreen();

  @override
  Widget build(BuildContext context) => const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
}

class _ProfileLoadError extends StatelessWidget {
  const _ProfileLoadError({
    required this.diagnostic,
    required this.onRetry,
    required this.onSignOut,
  });

  final String diagnostic;
  final VoidCallback onRetry;
  final Future<void> Function() onSignOut;

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('Could not load your profile. Check your connection.'),
                const SizedBox(height: 8),
                Text(diagnostic, textAlign: TextAlign.center),
                const SizedBox(height: 16),
                FilledButton(onPressed: onRetry, child: const Text('Retry')),
                TextButton(onPressed: onSignOut, child: const Text('Sign out')),
              ],
            ),
          ),
        ),
      );
}
