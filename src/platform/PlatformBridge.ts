import { ContactEntry, PermissionSnapshot } from '../core/types';

export interface PlatformExecutionOutcome {
  executed: boolean;
  verified: boolean;
  message: string;
  androidHandlerNote: string;
  launchUrl?: string;
  launchLabel?: string;
  openCameraPreview?: boolean;
  startTimer?: { label: string; durationSeconds: number };
  setVolumePercent?: number;
}

export interface PlatformBridge {
  readonly platformName: 'Web (Browser Sandbox)' | 'Android (Kotlin Native)' | 'Desktop';
  checkPermissions(): Promise<PermissionSnapshot>;
  requestMicrophonePermission(): Promise<'granted' | 'denied' | 'unsupported'>;
  requestNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'>;
  openApp(appName: string): Promise<PlatformExecutionOutcome>;
  openCamera(): Promise<PlatformExecutionOutcome>;
  openSystemSettings(section: string): Promise<PlatformExecutionOutcome>;
  toggleTorch(enable?: boolean): Promise<PlatformExecutionOutcome>;
  setVolume(levelPercent: number): Promise<PlatformExecutionOutcome>;
  setBrightness(levelPercent: number): Promise<PlatformExecutionOutcome>;
  setAlarm(alarmTime: string, label?: string): Promise<PlatformExecutionOutcome>;
  setTimer(durationSeconds: number, label?: string): Promise<PlatformExecutionOutcome>;
  prepareCall(contact: ContactEntry): Promise<PlatformExecutionOutcome>;
  prepareWhatsApp(contact: ContactEntry, message: string): Promise<PlatformExecutionOutcome>;
  preparePaymentAssist(recipient: string, amount: string, method: string): Promise<PlatformExecutionOutcome>;
}

export interface AndroidCapabilitySpec {
  id: string;
  feature: string;
  officialAndroidApi: string;
  permission: string;
  webBehavior: string;
}

export const ANDROID_WORKFLOW_SPECS: AndroidCapabilitySpec[] = [
  {
    id: 'overlay',
    feature: 'System-Wide Floating ULTRON Ring',
    officialAndroidApi: 'WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY + Settings.ACTION_MANAGE_OVERLAY_PERMISSION',
    permission: 'android.permission.SYSTEM_ALERT_WINDOW',
    webBehavior: 'Active inside browser viewport only; system overlay outside the browser requires Android OS.',
  },
  {
    id: 'wakeword',
    feature: 'Wake Word ("Hey ULTRON") Background Listener',
    officialAndroidApi: 'ForegroundService (microphone type) + SpeechRecognizer / VoiceInteractionService',
    permission: 'android.permission.RECORD_AUDIO + FOREGROUND_SERVICE_MICROPHONE',
    webBehavior: 'Runs only while tab is active with microphone permission granted; browsers suspend background audio.',
  },
  {
    id: 'contacts_call',
    feature: 'Contacts Lookup & Calling',
    officialAndroidApi: 'ContactsContract.CommonDataKinds.Phone + Intent.ACTION_CALL / ACTION_DIAL',
    permission: 'android.permission.READ_CONTACTS + CALL_PHONE',
    webBehavior: 'Uses local Contacts Directory, .vcf import, or Contact Picker API; opens tel: dialer after approval.',
  },
  {
    id: 'whatsapp',
    feature: 'WhatsApp Message Prefill',
    officialAndroidApi: 'Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/...")) with package com.whatsapp',
    permission: 'User explicit confirmation (no silent send)',
    webBehavior: 'Resolves contact, drafts message, requires Continue/Cancel approval, and opens wa.me prefilled link.',
  },
  {
    id: 'settings_device',
    feature: 'Wi-Fi, Bluetooth, Battery, Torch & Alarms',
    officialAndroidApi: 'Settings.ACTION_*_SETTINGS, CameraManager.setTorchMode, AudioManager, AlarmClock.ACTION_SET_ALARM',
    permission: 'CAMERA, MODIFY_AUDIO_SETTINGS, WRITE_SETTINGS, SET_ALARM',
    webBehavior: 'Live in-app timer & volume controls work directly; OS-locked toggles explain Android restriction.',
  },
  {
    id: 'payments',
    feature: 'Banking & UPI Payment Assistance',
    officialAndroidApi: 'UPI Deep Link Intent (upi://pay?...) handoff to official payment app',
    permission: 'Explicit user confirmation + biometric/UPI PIN inside official bank app only',
    webBehavior: 'Displays recipient, amount, and method for approval; never stores PINs/OTPs or automates transfers.',
  },
];

export const PLAY_STORE_DATA_SAFETY = [
  {
    category: 'Voice & Audio Input',
    collected: 'Processed transiently for STT transcription when microphone is active',
    shared: 'Sent to user-configured Gemini AI endpoint only',
    encrypted: true,
    userControl: 'Microphone permission & Wake Word toggle in Settings',
  },
  {
    category: 'Tasks & Smart Memory',
    collected: 'User-approved tasks, routines, language, and preferences',
    shared: 'Stored locally on device; memory context sent only with active AI chat turns',
    encrypted: true,
    userControl: 'View, edit, export, clear, or disable Smart Memory anytime',
  },
  {
    category: 'Sensitive Financial & Auth Data',
    collected: 'Never collected or stored (passwords, OTPs, CVVs, banking PINs blocked)',
    shared: 'Never shared or transmitted',
    encrypted: true,
    userControl: 'Automatic guardrail blocks sensitive storage; payments require official app auth',
  },
];
