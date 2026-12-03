import { createMemoryEntry } from './memoryService';
import { createTask } from './taskStore';
import {
  ApprovalRequest,
  ContactEntry,
  ExecutionStageResult,
  MemoryCategory,
  MemoryItem,
  ParsedAction,
  TaskItem,
} from './types';
import { PlatformBridge, PlatformExecutionOutcome } from '../platform/PlatformBridge';
import { findMatchingContacts } from '../platform/contactsStore';

export interface ExecutionContext {
  action: ParsedAction;
  contacts: ContactEntry[];
  tasks: TaskItem[];
  memoryEnabled: boolean;
  platform: PlatformBridge;
  onAddTask: (task: TaskItem) => void;
  onCompleteTaskByTitle: (titleQuery: string) => TaskItem | null;
  onAddMemory: (item: MemoryItem) => void;
  onStartTimer: (label: string, durationSeconds: number) => void;
  onSetVolume: (percent: number) => void;
  onOpenCameraPreview: () => void;
  onRequestApproval: (approval: ApprovalRequest) => void;
  onAppendExecutionFollowup: (text: string, trace: ExecutionStageResult[], launchUrl?: string, launchLabel?: string) => void;
}

export interface EngineResult {
  trace: ExecutionStageResult[];
  disambiguationContacts?: ContactEntry[];
  followupNote?: string;
  launchUrl?: string;
  launchLabel?: string;
}

export async function runTaskExecutionEngine(ctx: ExecutionContext): Promise<EngineResult> {
  const { action, platform, contacts } = ctx;
  const trace: ExecutionStageResult[] = [];

  // Stage 1: Understand
  trace.push({
    stage: 'Understand',
    status: 'passed',
    detail:
      action.type === 'none'
        ? 'Conversational query (no device/task mutation required).'
        : `Parsed intent "${action.type}"${action.target ? ` -> "${action.target}"` : ''}.`,
  });

  if (action.type === 'none') {
    return { trace };
  }

  // Stage 2: Validate
  if (action.type === 'save_memory') {
    const label = action.payload?.memoryLabel || action.target || 'User Preference';
    const val = action.payload?.memoryValue || action.payload?.message || '';
    const attempt = createMemoryEntry(
      (action.payload?.memoryCategory as MemoryCategory) || 'preference',
      label,
      val
    );
    if (!attempt.ok) {
      trace.push({ stage: 'Validate', status: 'blocked', detail: attempt.error });
      return { trace, followupNote: attempt.error };
    }
  }
  trace.push({
    stage: 'Validate',
    status: 'passed',
    detail: 'Intent parameters and safety guardrails validated.',
  });

  // Stage 3: Check Permissions
  const perms = await platform.checkPermissions();
  if (action.type === 'open_camera' && perms.camera === 'denied') {
    trace.push({
      stage: 'Check Permissions',
      status: 'blocked',
      detail: 'Camera permission is denied in browser settings.',
    });
    return {
      trace,
      followupNote: 'Camera access is currently denied. Enable camera permission in your browser site settings.',
    };
  }
  trace.push({
    stage: 'Check Permissions',
    status: 'passed',
    detail: `Checked runtime permissions (${platform.platformName}).`,
  });

  // Stage 4: Clarify if ambiguous
  if (action.needsClarification) {
    trace.push({
      stage: 'Clarify',
      status: 'pending_user',
      detail: action.clarificationQuestion || 'Additional detail required from user.',
    });
    return { trace };
  }

  // Contact disambiguation for call_contact / whatsapp_message
  if (action.type === 'call_contact' || action.type === 'whatsapp_message') {
    const matches = findMatchingContacts(contacts, action.target);
    if (matches.length === 0) {
      trace.push({
        stage: 'Clarify',
        status: 'blocked',
        detail: `No contact matching "${action.target}" found in Contacts Directory.`,
      });
      return {
        trace,
        followupNote: `No contact named "${action.target}" was found in your Contacts Directory. Add the contact in Profile -> Contacts first.`,
      };
    }
    if (matches.length > 1) {
      trace.push({
        stage: 'Clarify',
        status: 'pending_user',
        detail: `Found ${matches.length} contacts matching "${action.target}". Waiting for user disambiguation.`,
      });
      return {
        trace,
        disambiguationContacts: matches,
        followupNote: `Multiple contacts match "${action.target}". Select the exact recipient below:`,
      };
    }

    // Single unambiguous contact -> requires Universal Approval Modal!
    const contact = matches[0];
    trace.push({
      stage: 'Clarify',
      status: 'passed',
      detail: `Resolved contact "${contact.name}" (${contact.phone}).`,
    });
    trace.push({
      stage: 'Execute',
      status: 'pending_user',
      detail: 'Waiting for explicit Continue / Cancel confirmation in Universal Approval Modal.',
    });

    if (action.type === 'call_contact') {
      ctx.onRequestApproval({
        id: `apr_${Date.now()}`,
        category: 'call',
        title: 'Confirm Phone Call',
        summary: `Prepare to call ${contact.name}.`,
        details: [
          { label: 'Recipient', value: contact.name },
          { label: 'Phone Number', value: contact.phone },
          { label: 'Handler', value: 'Device Dialer (tel:)' },
        ],
        warningNote: 'Calling requires your explicit confirmation. No permanent approval is stored.',
        confirmLabel: 'Continue',
        onConfirm: async () => {
          const outcome = await platform.prepareCall(contact);
          ctx.onAppendExecutionFollowup(
            outcome.message,
            [
              ...trace.slice(0, 4),
              { stage: 'Execute', status: outcome.executed ? 'passed' : 'failed', detail: outcome.androidHandlerNote },
              { stage: 'Verify & Report', status: outcome.verified ? 'passed' : 'pending_user', detail: outcome.message },
            ],
            outcome.launchUrl,
            outcome.launchLabel
          );
        },
        onCancel: () => {
          ctx.onAppendExecutionFollowup('Phone call cancelled by user.', [
            ...trace.slice(0, 4),
            { stage: 'Execute', status: 'skipped', detail: 'User cancelled action.' },
          ]);
        },
      });
      return { trace };
    }

    // whatsapp_message
    const draftMsg = action.payload?.message?.trim() || 'Hello!';
    ctx.onRequestApproval({
      id: `apr_${Date.now()}`,
      category: 'whatsapp',
      title: 'Confirm WhatsApp Draft',
      summary: `Open WhatsApp with a prefilled message for ${contact.name}.`,
      details: [
        { label: 'Recipient', value: `${contact.name} (${contact.phone})` },
        { label: 'Draft Message', value: draftMsg },
        { label: 'Delivery', value: 'Prefills WhatsApp only; you tap Send inside WhatsApp' },
      ],
      warningNote: 'ULTRON will never claim a message is sent unless verified inside WhatsApp.',
      confirmLabel: 'Continue',
      onConfirm: async () => {
        const outcome = await platform.prepareWhatsApp(contact, draftMsg);
        ctx.onAppendExecutionFollowup(
          outcome.message,
          [
            ...trace.slice(0, 4),
            { stage: 'Execute', status: outcome.executed ? 'passed' : 'failed', detail: outcome.androidHandlerNote },
            { stage: 'Verify & Report', status: 'pending_user', detail: outcome.message },
          ],
          outcome.launchUrl,
          outcome.launchLabel
        );
      },
      onCancel: () => {
        ctx.onAppendExecutionFollowup('WhatsApp draft cancelled by user.', [
          ...trace.slice(0, 4),
          { stage: 'Execute', status: 'skipped', detail: 'User cancelled action.' },
        ]);
      },
    });
    return { trace };
  }

  // Payment assist -> always requires Universal Approval Modal
  if (action.type === 'payment_assist') {
    const recipient = action.target || 'Unspecified recipient';
    const amount = action.payload?.amount || 'Unspecified amount';
    const method = action.payload?.paymentMethod || 'Official UPI / Banking App';
    trace.push({ stage: 'Clarify', status: 'passed', detail: 'Payment summary prepared.' });
    trace.push({
      stage: 'Execute',
      status: 'pending_user',
      detail: 'Requires explicit Continue / Cancel review before handing off to official payment app.',
    });

    ctx.onRequestApproval({
      id: `apr_${Date.now()}`,
      category: 'payment',
      title: 'Banking & Payment Assistance',
      summary: 'Review transaction details before authenticating inside your official payment app.',
      details: [
        { label: 'Recipient', value: recipient },
        { label: 'Amount', value: amount },
        { label: 'Payment Method', value: method },
        { label: 'Security Policy', value: 'No PINs/OTPs stored; no automated transfer' },
      ],
      warningNote: 'You must authenticate explicitly inside your official banking or UPI app.',
      confirmLabel: 'Continue',
      onConfirm: async () => {
        const outcome = await platform.preparePaymentAssist(recipient, amount, method);
        ctx.onAppendExecutionFollowup(outcome.message, [
          ...trace.slice(0, 4),
          { stage: 'Execute', status: 'passed', detail: outcome.androidHandlerNote },
          { stage: 'Verify & Report', status: 'pending_user', detail: outcome.message },
        ]);
      },
      onCancel: () => {
        ctx.onAppendExecutionFollowup('Payment assistance cancelled by user.', [
          ...trace.slice(0, 4),
          { stage: 'Execute', status: 'skipped', detail: 'User cancelled action.' },
        ]);
      },
    });
    return { trace };
  }

  trace.push({ stage: 'Clarify', status: 'passed', detail: 'Intent unambiguous.' });

  // Stage 5 & 6: Execute via platform/core handler & Verify honestly
  let outcome: PlatformExecutionOutcome | null = null;

  switch (action.type) {
    case 'create_task': {
      const task = createTask({
        title: action.target || action.payload?.message || 'Untitled Task',
        priority: action.payload?.priority || 'medium',
        dueAt: action.payload?.dueTime || '',
        recurring: action.payload?.recurring || 'none',
      });
      ctx.onAddTask(task);
      trace.push({ stage: 'Execute', status: 'passed', detail: `Created task "${task.title}".` });
      trace.push({ stage: 'Verify & Report', status: 'passed', detail: 'Task persisted to My Tasks.' });
      return { trace };
    }
    case 'complete_task': {
      const matched = ctx.onCompleteTaskByTitle(action.target);
      if (matched) {
        trace.push({ stage: 'Execute', status: 'passed', detail: `Marked "${matched.title}" complete.` });
        trace.push({ stage: 'Verify & Report', status: 'passed', detail: 'Task list updated.' });
      } else {
        trace.push({ stage: 'Execute', status: 'failed', detail: `No open task matched "${action.target}".` });
        trace.push({ stage: 'Verify & Report', status: 'failed', detail: 'No task modified.' });
      }
      return { trace };
    }
    case 'list_tasks': {
      trace.push({ stage: 'Execute', status: 'passed', detail: `Read ${ctx.tasks.length} tasks.` });
      trace.push({ stage: 'Verify & Report', status: 'passed', detail: 'Reported current task summary.' });
      return { trace };
    }
    case 'save_memory': {
      if (!ctx.memoryEnabled) {
        trace.push({ stage: 'Execute', status: 'blocked', detail: 'Smart Memory is currently turned off in Settings.' });
        return { trace, followupNote: 'Smart Memory is turned off. Enable it in Smart Memory or Settings to save preferences.' };
      }
      const attempt = createMemoryEntry(
        (action.payload?.memoryCategory as MemoryCategory) || 'preference',
        action.payload?.memoryLabel || action.target || 'Preference',
        action.payload?.memoryValue || action.payload?.message || ''
      );
      if (attempt.ok) {
        ctx.onAddMemory(attempt.item);
        trace.push({ stage: 'Execute', status: 'passed', detail: `Saved "${attempt.item.label}" to Smart Memory.` });
        trace.push({ stage: 'Verify & Report', status: 'passed', detail: 'Memory entry stored.' });
      }
      return { trace };
    }
    case 'open_app':
      outcome = await platform.openApp(action.target);
      break;
    case 'open_camera':
      outcome = await platform.openCamera();
      if (outcome.openCameraPreview) {
        ctx.onOpenCameraPreview();
      }
      break;
    case 'open_settings':
      outcome = await platform.openSystemSettings(action.target);
      break;
    case 'toggle_torch':
      outcome = await platform.toggleTorch(true);
      break;
    case 'set_volume':
      outcome = await platform.setVolume(action.payload?.level ?? 75);
      if (outcome.setVolumePercent !== undefined) {
        ctx.onSetVolume(outcome.setVolumePercent);
      }
      break;
    case 'set_brightness':
      outcome = await platform.setBrightness(action.payload?.level ?? 70);
      break;
    case 'set_alarm':
      outcome = await platform.setAlarm(action.payload?.alarmTime || action.target, action.payload?.message);
      break;
    case 'set_timer':
      outcome = await platform.setTimer(action.payload?.durationSeconds ?? 60, action.target || 'Timer');
      if (outcome.startTimer) {
        ctx.onStartTimer(outcome.startTimer.label, outcome.startTimer.durationSeconds);
      }
      break;
    default:
      break;
  }

  if (outcome) {
    trace.push({
      stage: 'Execute',
      status: outcome.executed ? 'passed' : 'blocked',
      detail: outcome.androidHandlerNote,
    });
    trace.push({
      stage: 'Verify & Report',
      status: outcome.verified ? 'passed' : outcome.executed ? 'pending_user' : 'blocked',
      detail: outcome.message,
    });
    return {
      trace,
      followupNote: outcome.message,
      launchUrl: outcome.launchUrl,
      launchLabel: outcome.launchLabel,
    };
  }

  return { trace };
}
