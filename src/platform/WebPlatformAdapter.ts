import { ContactEntry, PermissionSnapshot } from '../core/types';
import { PlatformBridge, PlatformExecutionOutcome } from './PlatformBridge';
import { normalizePhoneForDial, normalizePhoneForWhatsApp } from './contactsStore';

export class WebPlatformAdapter implements PlatformBridge {
  readonly platformName = 'Web (Browser Sandbox)' as const;

  async checkPermissions(): Promise<PermissionSnapshot> {
    let microphone: PermissionSnapshot['microphone'] = 'unsupported';
    let camera: PermissionSnapshot['camera'] = 'unsupported';

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const mic = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        microphone = mic.state;
      } catch {
        microphone = navigator.mediaDevices ? 'prompt' : 'unsupported';
      }
      try {
        const cam = await navigator.permissions.query({ name: 'camera' as PermissionName });
        camera = cam.state;
      } catch {
        camera = navigator.mediaDevices ? 'prompt' : 'unsupported';
      }
    } else if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
      microphone = 'prompt';
      camera = 'prompt';
    }

    let notifications: PermissionSnapshot['notifications'] = 'unsupported';
    if (typeof window !== 'undefined' && 'Notification' in window) {
      notifications = Notification.permission;
    }

    return {
      microphone,
      camera,
      notifications,
      androidOverlay: 'requires_android_os',
      androidContacts: 'requires_android_os_or_picker',
      androidSystemWrite: 'requires_android_os',
    };
  }

  async requestMicrophonePermission(): Promise<'granted' | 'denied' | 'unsupported'> {
    if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return 'granted';
    } catch {
      return 'denied';
    }
  }

  async requestNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.requestPermission();
  }

  async openApp(appName: string): Promise<PlatformExecutionOutcome> {
    const clean = appName.trim();
    const knownWebApps: Record<string, string> = {
      whatsapp: 'https://web.whatsapp.com/',
      youtube: 'https://www.youtube.com/',
      gmail: 'https://mail.google.com/',
      maps: 'https://maps.google.com/',
      calendar: 'https://calendar.google.com/',
      spotify: 'https://open.spotify.com/',
    };
    const key = clean.toLowerCase();
    const matchedUrl = Object.entries(knownWebApps).find(([k]) => key.includes(k))?.[1];

    if (matchedUrl) {
      return {
        executed: true,
        verified: false,
        message: `Web apps cannot launch native Android packages directly. Prepared verified web link for ${clean}.`,
        androidHandlerNote: `Android handler uses PackageManager.getLaunchIntentForPackage() for "${clean}".`,
        launchUrl: matchedUrl,
        launchLabel: `Open ${clean}`,
      };
    }

    return {
      executed: false,
      verified: false,
      message: `Cannot launch native app "${clean}" from a browser sandbox due to OS security isolation.`,
      androidHandlerNote: `On Android, ULTRON resolves "${clean}" via PackageManager.getLaunchIntentForPackage() after verifying installation.`,
    };
  }

  async openCamera(): Promise<PlatformExecutionOutcome> {
    if (!navigator.mediaDevices?.getUserMedia) {
      return {
        executed: false,
        verified: false,
        message: 'Camera API is unavailable in this browser environment.',
        androidHandlerNote: 'Android uses MediaStore.ACTION_IMAGE_CAPTURE.',
      };
    }
    return {
      executed: true,
      verified: true,
      openCameraPreview: true,
      message: 'Opening live browser camera viewfinder.',
      androidHandlerNote: 'Android native handler launches MediaStore.ACTION_IMAGE_CAPTURE.',
    };
  }

  async openSystemSettings(section: string): Promise<PlatformExecutionOutcome> {
    const clean = section.trim() || 'Device Settings';
    const mapping: Record<string, string> = {
      wifi: 'Settings.ACTION_WIFI_SETTINGS',
      bluetooth: 'Settings.ACTION_BLUETOOTH_SETTINGS',
      battery: 'Settings.ACTION_BATTERY_SAVER_SETTINGS',
      overlay: 'Settings.ACTION_MANAGE_OVERLAY_PERMISSION',
    };
    const intentName =
      Object.entries(mapping).find(([k]) => clean.toLowerCase().includes(k))?.[1] ??
      'Settings.ACTION_SETTINGS';

    return {
      executed: false,
      verified: false,
      message: `Browsers do not permit web apps to open or modify OS ${clean} settings. On Android, ULTRON opens ${intentName} directly when OS restricts silent toggling.`,
      androidHandlerNote: `Official Android Intent: ${intentName}`,
    };
  }

  async toggleTorch(enable = true): Promise<PlatformExecutionOutcome> {
    if (!navigator.mediaDevices?.getUserMedia) {
      return {
        executed: false,
        verified: false,
        message: 'Flashlight hardware access is not supported in this browser.',
        androidHandlerNote: 'Android uses CameraManager.setTorchMode(cameraId, enabled).',
      };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      const track = stream.getVideoTracks()[0];
      const capabilities = track?.getCapabilities?.() as Record<string, unknown> | undefined;
      if (capabilities && 'torch' in capabilities) {
        await track.applyConstraints({
          advanced: [{ torch: enable } as MediaTrackConstraintSet],
        });
        return {
          executed: true,
          verified: true,
          message: `Device torch turned ${enable ? 'ON' : 'OFF'} via MediaTrackCapabilities.`,
          androidHandlerNote: 'Android uses CameraManager.setTorchMode().',
        };
      }
      stream.getTracks().forEach((t) => t.stop());
      return {
        executed: false,
        verified: false,
        message: 'This device or browser does not expose a camera torch constraint to web pages.',
        androidHandlerNote: 'Android native handler calls CameraManager.setTorchMode() with CAMERA permission.',
      };
    } catch {
      return {
        executed: false,
        verified: false,
        message: 'Camera permission is required or no rear flashlight hardware was detected.',
        androidHandlerNote: 'Android native handler calls CameraManager.setTorchMode().',
      };
    }
  }

  async setVolume(levelPercent: number): Promise<PlatformExecutionOutcome> {
    const clamped = Math.max(0, Math.min(100, Math.round(levelPercent)));
    return {
      executed: true,
      verified: true,
      setVolumePercent: clamped,
      message: `Adjusted ULTRON assistant speech volume to ${clamped}%. OS media/ringer volume requires Android AudioManager.`,
      androidHandlerNote: 'Android AudioManager.setStreamVolume() controls device streams when permitted.',
    };
  }

  async setBrightness(levelPercent: number): Promise<PlatformExecutionOutcome> {
    const clamped = Math.max(0, Math.min(100, Math.round(levelPercent)));
    return {
      executed: false,
      verified: false,
      message: `Cannot adjust hardware screen brightness (${clamped}%) from a web browser. On Android, this requires WRITE_SETTINGS permission or opens Display Settings.`,
      androidHandlerNote: 'Android uses Settings.System.SCREEN_BRIGHTNESS with ACTION_MANAGE_WRITE_SETTINGS.',
    };
  }

  async setAlarm(alarmTime: string, label?: string): Promise<PlatformExecutionOutcome> {
    return {
      executed: false,
      verified: false,
      message: `System clock alarms (${alarmTime || 'unspecified'}${label ? ` · ${label}` : ''}) require Android AlarmClock.ACTION_SET_ALARM. You can create a persistent ULTRON reminder task in My Tasks instead.`,
      androidHandlerNote: 'Android uses Intent(AlarmClock.ACTION_SET_ALARM) with SET_ALARM permission.',
    };
  }

  async setTimer(durationSeconds: number, label?: string): Promise<PlatformExecutionOutcome> {
    const validSeconds = Math.max(5, Math.min(86400, Math.round(durationSeconds || 60)));
    return {
      executed: true,
      verified: true,
      startTimer: {
        label: label?.trim() || 'ULTRON Timer',
        durationSeconds: validSeconds,
      },
      message: `Started live in-app countdown timer for ${validSeconds}s${label ? ` (${label})` : ''}.`,
      androidHandlerNote: 'Android native handler uses AlarmClock.ACTION_SET_TIMER for system clock timers.',
    };
  }

  async prepareCall(contact: ContactEntry): Promise<PlatformExecutionOutcome> {
    const cleanPhone = normalizePhoneForDial(contact.phone);
    if (!cleanPhone) {
      return {
        executed: false,
        verified: false,
        message: `Contact "${contact.name}" does not have a valid phone number.`,
        androidHandlerNote: 'Android uses ContactsContract + Intent.ACTION_CALL.',
      };
    }
    return {
      executed: true,
      verified: false,
      launchUrl: `tel:${cleanPhone}`,
      launchLabel: `Call ${contact.name} (${contact.phone})`,
      message: `Prepared phone dialer link for ${contact.name} (${contact.phone}). Browser cannot verify call connection—complete the call in your device dialer.`,
      androidHandlerNote: 'Android uses Intent.ACTION_CALL (with CALL_PHONE permission) or Intent.ACTION_DIAL.',
    };
  }

  async prepareWhatsApp(contact: ContactEntry, message: string): Promise<PlatformExecutionOutcome> {
    const digits = normalizePhoneForWhatsApp(contact.phone);
    if (!digits) {
      return {
        executed: false,
        verified: false,
        message: `Contact "${contact.name}" needs a country-code phone number for WhatsApp.`,
        androidHandlerNote: 'Android opens WhatsApp via wa.me deep link.',
      };
    }
    const encoded = encodeURIComponent(message);
    const url = `https://wa.me/${digits}?text=${encoded}`;
    return {
      executed: true,
      verified: false,
      launchUrl: url,
      launchLabel: `Open WhatsApp draft for ${contact.name}`,
      message: `WhatsApp draft prepared for ${contact.name}. Not marked as sent—open WhatsApp and tap Send to deliver.`,
      androidHandlerNote: 'Android opens Intent.ACTION_VIEW with WhatsApp package com.whatsapp.',
    };
  }

  async preparePaymentAssist(
    recipient: string,
    amount: string,
    method: string
  ): Promise<PlatformExecutionOutcome> {
    return {
      executed: true,
      verified: false,
      message: `Payment summary prepared (${recipient} · ${amount} · ${method}). ULTRON never automates transfers or stores PINs/OTPs—authenticate and complete this transfer inside your official payment app.`,
      androidHandlerNote: 'Android opens official UPI/Banking app via upi://pay intent; authentication occurs exclusively inside the bank app.',
    };
  }
}
