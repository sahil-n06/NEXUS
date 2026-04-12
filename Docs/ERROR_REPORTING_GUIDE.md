# Error Reporting System - Implementation & Guide

## 🚀 Overview

The error reporting system allows users to report issues directly from toast notifications. It captures full technical context, handles offline states gracefully, and centralizes reporting via the backend support endpoint.

### Key Features
- **Automatic Context**: Captures stack traces, checkpoints, device info, and app versions.
- **Offline Resilience**: Queues reports while offline and retries automatically when connection is restored.
- **Seamless UI**: Adds a "Report" button to error toasts for one-click submission.
- **Centralized Logs**: Sends all data to `/support/contact` for ticket generation.

---

## 🏗️ Architecture

1. **Frontend**: `useToastWithReporting` catches errors and shows a toast with a "Report" button.
2. **Context**: `ErrorReportingService` builds a JSON payload with metadata.
3. **Bridge**: `preload.ts` forwards the request via IPC as `support:reportError`.
4. **Backend**: `SupportService` in Electron sends the finalized POST request to the cloud API.

---

## 📂 File Structure

| Layer | File | Responsibility |
| :--- | :--- | :--- |
| **Hook** | `useToastWithReporting.ts` | Enhanced toast with auto-report button. |
| **Hook** | `useErrorReporting.ts` | Logic for capturing context and handling offline queue. |
| **Service** | `errorReporting.service.ts` | Builds payload; checks network via IPC. |
| **IPC** | `support.handlers.ts` | Main process handlers for bridge calls. |
| **Service** | `SupportService.ts` | Formats final API call to `/support/contact`. |

---

## 🛠️ Usage Examples

### 1. Basic Error Toast (Recommended)
```tsx
import { useToastWithReporting } from '@/hooks/useToastWithReporting';

const toast = useToastWithReporting('user@example.com', 'John Doe');

try {
  await someOperation();
} catch (error) {
  // Automatically adds "Report" button
  toast.error('Operation Failed', error.message, 'operation.checkpoint');
}
```

### 2. Handling Offline Reports
The system automatically detects network status. If offline:
- The toast button label changes to **"Queue Report"**.
- Reports are stored in a local queue and retried once `useNetworkStatus` detects reconnection.

---

## 📊 Error JSON Schema

When reported, the following payload is sent to the backend:

```json
{
  "name": "User Name",
  "email": "user@example.com",
  "message": "Full error description with checkpoint and sys info",
  "subject": "[ERROR] Description",
  "metadata": {
    "deviceId": "unique-id",
    "platform": "electron",
    "appVersion": "1.0.0",
    "timestamp": "ISO-8601",
    "context": {
      "checkpoint": "location.of.error",
      "stack": "Stack trace here..."
    }
  }
}
```

---

## 🛠️ Maintenance & Testing

- **Checkpoints**: Use dot notation (e.g., `chat.message.send`) to identify error locations.
- **Testing**: Use browser DevTools to simulate offline state; verify "Queue Report" toast appears.
- **Logs**: Monitor Electron logs for `✅ Error report submitted` or `❌ Failed to submit`.

---
*Created: 2026-03-06 | Version: 1.0.0*
