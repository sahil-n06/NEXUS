# 🧪 Postman API Testing Guide - SuperPortal Backend

Complete guide for testing all Backend API endpoints using Postman.

---

## 📋 Table of Contents
1. [Initial Setup](#initial-setup)
2. [Environment Variables](#environment-variables)
3. [User Authentication Testing](#user-authentication-testing)
4. [Admin Authentication Testing](#admin-authentication-testing)
5. [User Management Endpoints](#user-management-endpoints)
6. [Test Data Creation](#test-data-creation)
7. [Render Deployment Guide](#render-deployment-guide)

---

## 🔧 Initial Setup

### Step 1: Install Postman
- Download from: https://www.postman.com/downloads/
- Install and create a free account

### Step 2: Create Two Collections
1. Open Postman
2. Create **Collection 1**: `SuperPortal - User API`
   - Description: "Desktop App User Authentication & Management"
3. Create **Collection 2**: `SuperPortal - Admin API`
   - Description: "Admin Portal Authentication & Management"

### Step 3: Set Base URL
- Local User API: `http://localhost:3000/api`
- Local Admin API: `http://localhost:3000/api/admin`

---

## 🌍 Environment Variables

### Create Two Postman Environments

#### Environment 1: SuperPortal User (Desktop App)

1. Click **"Environments"** (left sidebar)
2. Click **"+"** to create new environment
3. Name it: `SuperPortal User - Local`
4. Add these variables:

| Variable Name | Initial Value | Current Value |
|--------------|---------------|---------------|
| `base_url` | `http://localhost:3000/api` | `http://localhost:3000/api` |
| `user_token` | (leave empty) | (will be auto-filled) |
| `refresh_token` | (leave empty) | (will be auto-filled) |
| `user_id` | (leave empty) | (will be auto-filled) |

#### Environment 2: SuperPortal Admin (Admin Portal)

1. Click **"+"** to create another environment
2. Name it: `SuperPortal Admin - Local`
3. Add these variables:

| Variable Name | Initial Value | Current Value |
|--------------|---------------|---------------|
| `base_url` | `http://localhost:3000/api/admin` | `http://localhost:3000/api/admin` |
| `admin_token` | (leave empty) | (will be auto-filled) |
| `admin_refresh_token` | (leave empty) | (will be auto-filled) |
| `admin_id` | (leave empty) | (will be auto-filled) |

5. Click **Save**
6. Select environment from dropdown (top-right) based on what you're testing

---

## 🔐 User Authentication Testing

**Collection:** SuperPortal - User API  
**Environment:** SuperPortal User - Local

### 1. User Registration
  { expiresIn: '24h' }
);

console.log('Generated Token:');
console.log(token);
console.log('\nUser ID:');
console.log(userId.toString());
```

Run it:
```cmd
cd Backend
node generate-token.js
```

Copy the generated token and save it in Postman environment variable `token`.

---

## 📡 API Endpoints Testing



**Request:**
```
POST {{base_url}}/auth/register
```

**Headers:**
```
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "SecurePass@123"
}
```

**Expected Response (201 Created):**
```json
{
  "data": {
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "name": "John Doe",
      "email": "john@example.com",
      "role": "user",
      "status": "active",
      "subscriptionStatus": "trial"
    },
    "authentication": {
      "sessionToken": "eyJhbGc...",
      "refreshToken": "eyJhbGc...",
      "expiresIn": "30 days",
      "message": "Trial account created. Session valid for 30 days."
    }
  }
}
```

**Postman Test Script:**
```javascript
pm.test("Status code is 201", function () {
    pm.response.to.have.status(201);
});

pm.test("Save tokens", function () {
    var jsonData = pm.response.json();
    pm.environment.set("user_token", jsonData.data.authentication.sessionToken);
    pm.environment.set("refresh_token", jsonData.data.authentication.refreshToken);
    pm.environment.set("user_id", jsonData.data.user.id);
});
```

---

### 2. User Login

**Request:**
```
POST {{base_url}}/auth/login
```

**Headers:**
```
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "email": "john@example.com",
  "password": "SecurePass@123"
}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "name": "John Doe",
      "email": "john@example.com",
      "role": "user",
      "status": "active",
      "subscriptionStatus": "active"
    },
    "authentication": {
      "sessionToken": "eyJhbGc...",
      "refreshToken": "eyJhbGc...",
      "expiresIn": "90 days",
      "message": "Logged in successfully"
    }
  }
}
```

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Save tokens", function () {
    var jsonData = pm.response.json();
    pm.environment.set("user_token", jsonData.data.authentication.sessionToken);
    pm.environment.set("refresh_token", jsonData.data.authentication.refreshToken);
});
```

---

### 3. Refresh User Session

**Request:**
```
POST {{base_url}}/auth/refresh
```

**Headers:**
```
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "refreshToken": "{{refresh_token}}"
}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "sessionToken": "eyJhbGc...",
    "expiresIn": "90 days"
  }
}
```

---

### 4. Verify User Session

**Request:**
```
GET {{base_url}}/auth/verify
```

**Headers:**
```
Authorization: Bearer {{user_token}}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "valid": true,
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "email": "john@example.com"
    },
    "session": {
      "expiresAt": "2025-02-17T10:30:00.000Z",
      "remainingDays": 75,
      "needsRenewal": false
    }
  }
}
```

---

## 👨‍💼 Admin Authentication Testing

**Collection:** SuperPortal - Admin API  
**Environment:** SuperPortal Admin - Local

### 1. Create First Admin (Manual Setup)

Since this is your first admin, create it manually in MongoDB:

**Using MongoDB Compass:**
1. Connect to your database
2. Navigate to `admins` collection
3. Insert document:

```json
{
  "name": "Super Admin",
  "email": "superadmin@superportal.com",
  "password": "$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY5GyLXL.rNaLCG",
  "role": "superadmin",
  "status": "active",
  "loginAttempts": 0,
  "createdAt": new Date(),
  "updatedAt": new Date()
}
```

**Password:** `Admin@123456` (bcrypt 12 rounds)

---

### 2. Admin Login

**Request:**
```
POST {{base_url}}/auth/login
```

**Headers:**
```
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "email": "superadmin@superportal.com",
  "password": "Admin@123456"
}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "admin": {
      "id": "507f1f77bcf86cd799439011",
      "name": "Super Admin",
      "email": "superadmin@superportal.com",
      "role": "superadmin",
      "status": "active",
      "lastLogin": "2025-11-19T10:30:00.000Z"
    },
    "authentication": {
      "accessToken": "eyJhbGc...",
      "refreshToken": "eyJhbGc...",
      "expiresIn": "8 hours",
      "message": "Use accessToken for admin portal authentication"
    }
  }
}
```

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Save admin tokens", function () {
    var jsonData = pm.response.json();
    pm.environment.set("admin_token", jsonData.data.authentication.accessToken);
    pm.environment.set("admin_refresh_token", jsonData.data.authentication.refreshToken);
    pm.environment.set("admin_id", jsonData.data.admin.id);
});

pm.test("Token type is admin", function () {
    var token = pm.response.json().data.authentication.accessToken;
    var base64Payload = token.split('.')[1];
    var payload = JSON.parse(atob(base64Payload));
    pm.expect(payload.type).to.eql("admin");
});
```

**Testing Account Lockout:**

Try 5 failed login attempts:
```json
{
  "email": "superadmin@superportal.com",
  "password": "WrongPassword"
}
```

On 5th attempt, you'll get:
```json
{
  "error": {
    "code": "ACCOUNT_LOCKED",
    "message": "Account is locked due to multiple failed login attempts. Try again in 60 minutes."
  }
}
```

---

### 3. Admin Token Refresh

**Request:**
```
POST {{base_url}}/auth/refresh
```

**Headers:**
```
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "refreshToken": "{{admin_refresh_token}}"
}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "accessToken": "eyJhbGc...",
    "expiresIn": "8 hours",
    "admin": {
      "id": "507f1f77bcf86cd799439011",
      "role": "superadmin"
    }
  }
}
```

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Update admin token", function () {
    var jsonData = pm.response.json();
    pm.environment.set("admin_token", jsonData.data.accessToken);
});
```

---

### 4. Verify Admin Token

**Request:**
```
GET {{base_url}}/auth/verify
```

**Headers:**
```
Authorization: Bearer {{admin_token}}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "valid": true,
    "admin": {
      "id": "507f1f77bcf86cd799439011",
      "name": "Super Admin",
      "email": "superadmin@superportal.com",
      "role": "superadmin",
      "status": "active"
    },
    "session": {
      "expiresAt": "2025-11-19T18:30:00.000Z",
      "remainingHours": 7,
      "needsRenewal": false
    }
  }
}
```

---

### 5. Get Admin Profile

**Request:**
```
GET {{base_url}}/profile
```

**Headers:**
```
Authorization: Bearer {{admin_token}}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "id": "507f1f77bcf86cd799439011",
    "name": "Super Admin",
    "email": "superadmin@superportal.com",
    "role": "superadmin",
    "status": "active",
    "avatar": null,
    "lastLogin": "2025-11-19T10:30:00.000Z",
    "loginAttempts": 0,
    "createdAt": "2025-11-15T10:00:00.000Z",
    "updatedAt": "2025-11-19T10:30:00.000Z"
  }
}
```

---

### 6. Update Admin Profile

**Request:**
```
PUT {{base_url}}/profile
```

**Headers:**
```
Authorization: Bearer {{admin_token}}
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "name": "Super Admin Updated",
  "avatar": "https://example.com/avatar.jpg"
}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "id": "507f1f77bcf86cd799439011",
    "name": "Super Admin Updated",
    "email": "superadmin@superportal.com",
    "role": "superadmin",
    "avatar": "https://example.com/avatar.jpg"
  }
}
```

---

### 7. Change Admin Password

**Request:**
```
POST {{base_url}}/change-password
```

**Headers:**
```
Authorization: Bearer {{admin_token}}
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "currentPassword": "Admin@123456",
  "newPassword": "NewAdmin@789012"
}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "message": "Password changed successfully"
  }
}
```

**Password Requirements:**
- Minimum 8 characters
- At least 1 uppercase letter
- At least 1 lowercase letter
- At least 1 number
- At least 1 special character (@$!%*?&)

---

### 8. Admin Logout

**Request:**
```
POST {{base_url}}/auth/logout
```

**Headers:**
```
Authorization: Bearer {{admin_token}}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "message": "Logged out successfully"
  }
}
```

---

## 👥 User Management Endpoints

**(Admin Only - Use Admin Token)**

**Collection:** SuperPortal - Admin API  
**Environment:** SuperPortal Admin - Local

### 1. Health Check (No Auth Required)

**Purpose:** Check if server is running

**Request:**
```
GET {{base_url}}/health
```

**Headers:** None required

**Expected Response (200 OK):**
```json
{
  "status": "OK",
  "uptime": 123.456,
  "timestamp": "2025-11-19T10:30:00.000Z",
  "database": "MongoDB",
  "version": "1.0.0"
}
```

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Response has status OK", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.status).to.eql("OK");
});
```

---

### 2. Get All Users

**Purpose:** Retrieve paginated list of users with filtering

**Request:**
```
GET {{base_url}}/users
```

**Headers:**
```
Authorization: Bearer {{admin_token}}
```

**Query Parameters (Optional):**
- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 20, max: 100)
- `search` (string): Search by name or email
- `role` (string): Filter by role (`user`, `admin`, `superadmin`, `support`)
- `status` (string): Filter by status (`active`, `disabled`, `pending`)

**Example with Filters:**
```
GET {{base_url}}/users?page=1&limit=10&role=admin&status=active&search=john
```

**Expected Response (200 OK):**
```json
{
  "data": [
    {
      "id": "507f1f77bcf86cd799439011",
      "name": "Test Admin",
      "email": "admin@test.com",
      "role": "superadmin",
      "status": "active",
      "subscriptionStatus": "none",
      "lastSeen": null,
      "tags": [],
      "preferences": {},
      "createdAt": "2025-11-19T10:00:00.000Z",
      "updatedAt": "2025-11-19T10:00:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Response has data array", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData).to.have.property('data');
    pm.expect(jsonData.data).to.be.an('array');
});

pm.test("Response has pagination meta", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData).to.have.property('meta');
    pm.expect(jsonData.meta).to.have.all.keys('page', 'limit', 'total', 'totalPages');
});

// Save first user ID for next requests
if (pm.response.json().data.length > 0) {
    pm.environment.set("user_id", pm.response.json().data[0].id);
}
```

**Possible Errors:**
- `401 UNAUTHORIZED`: Missing or invalid token
- `403 FORBIDDEN`: Insufficient permissions (requires admin/superadmin/support role)
- `429 TOO_MANY_REQUESTS`: Rate limit exceeded

---

### 3. Get User By ID

**Purpose:** Get detailed information about a specific user

**Request:**
```
GET {{base_url}}/users/{{user_id}}
```

**Headers:**
```
Authorization: Bearer {{admin_token}}
```

**Path Parameters:**
- `id` (required): MongoDB ObjectId of the user

**Expected Response (200 OK):**
```json
{
  "data": {
    "id": "507f1f77bcf86cd799439011",
    "name": "Test Admin",
    "email": "admin@test.com",
    "role": "superadmin",
    "status": "active",
    "subscriptionStatus": "none",
    "apiKeys": [],
    "licenses": [],
    "payments": [],
    "installedModels": [],
    "conversationsCount": 0,
    "modelsInstalled": 0,
    "createdAt": "2025-11-19T10:00:00.000Z",
    "updatedAt": "2025-11-19T10:00:00.000Z"
  }
}
```

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Response has user data", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.data).to.have.property('id');
    pm.expect(jsonData.data).to.have.property('email');
});
```

**Possible Errors:**
- `400 BAD_REQUEST`: Invalid MongoDB ObjectId format
- `404 USER_NOT_FOUND`: User doesn't exist
- `401 UNAUTHORIZED`: Missing or invalid token
- `403 FORBIDDEN`: Insufficient permissions

---

### 4. Update User

**Purpose:** Update user information

**Request:**
```
PUT {{base_url}}/users/{{user_id}}
```

**Headers:**
```
Authorization: Bearer {{admin_token}}
Content-Type: application/json
```

**Body (JSON):** All fields are optional
```json
{
  "name": "Updated Name",
  "email": "updated@test.com",
  "role": "admin",
  "status": "active",
  "tags": ["premium", "verified"],
  "preferences": {
    "theme": "dark",
    "notifications": true
  }
}
```

**Field Validations:**
- `name`: String, 1-100 characters
- `email`: Valid email, max 255 characters
- `role`: Enum (`user`, `admin`, `superadmin`, `support`)
- `status`: Enum (`active`, `disabled`, `pending`)
- `tags`: Array of strings
- `preferences`: Object

**Expected Response (200 OK):**
```json
{
  "data": {
    "id": "507f1f77bcf86cd799439011",
    "name": "Updated Name",
    "email": "updated@test.com",
    "role": "admin",
    "status": "active",
    "tags": ["premium", "verified"],
    "preferences": {
      "theme": "dark",
      "notifications": true
    },
    "updatedAt": "2025-11-19T11:00:00.000Z"
  }
}
```

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("User updated successfully", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.data.name).to.eql("Updated Name");
});
```

**Possible Errors:**
- `400 NO_UPDATES`: No fields provided to update
- `400 VALIDATION_ERROR`: Invalid field values
- `404 USER_NOT_FOUND`: User doesn't exist
- `401 UNAUTHORIZED`: Missing or invalid token
- `403 FORBIDDEN`: Requires admin or superadmin role

---

### 5. Delete User

**Purpose:** Permanently delete a user and all related data

**Request:**
```
DELETE {{base_url}}/users/{{user_id}}
```

**Headers:**
```
Authorization: Bearer {{admin_token}}
```

**Path Parameters:**
- `id` (required): MongoDB ObjectId of the user to delete

**Expected Response (200 OK):**
```json
{
  "data": {
    "message": "User deleted successfully"
  }
}
```

**Side Effects:**
- Deletes all user's API keys
- Removes user from licenses (sets userId to null)
- Deletes all user's installed models
- Deletes all user's conversations

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("User deleted", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.data.message).to.include("deleted");
});
```

**Possible Errors:**
- `404 USER_NOT_FOUND`: User doesn't exist
- `401 UNAUTHORIZED`: Missing or invalid token
- `403 FORBIDDEN`: Requires superadmin role only

---

### 6. Impersonate User

**Purpose:** Generate temporary token to access system as another user

**Request:**
```
POST {{base_url}}/users/{{user_id}}/impersonate
```

**Headers:**
```
Authorization: Bearer {{token}}
```

**Body:** None required

**Expected Response (200 OK):**
```json
{
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "name": "Target User",
      "email": "user@test.com",
      "role": "user"
    }
  }
}
```

**Usage:**
- Use the returned `token` to make API calls as the impersonated user
- Token expires in 1 hour
- Token includes `impersonatedBy` field for audit trails

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Token generated", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.data).to.have.property('token');
    
    // Save impersonation token
    pm.environment.set("impersonate_token", jsonData.data.token);
});
```

**Possible Errors:**
- `404 USER_NOT_FOUND`: Target user doesn't exist
- `401 UNAUTHORIZED`: Missing or invalid token
- `403 FORBIDDEN`: Requires superadmin role only

---

### 7. Bulk Disable Users

**Purpose:** Disable multiple users at once

**Request:**
```
POST {{base_url}}/users/bulk-disable
```

**Headers:**
```
Authorization: Bearer {{token}}
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "userIds": [
    "507f1f77bcf86cd799439011",
    "507f1f77bcf86cd799439012",
    "507f1f77bcf86cd799439013"
  ]
}
```

**Expected Response (200 OK):**
```json
{
  "data": {
    "message": "3 users disabled successfully",
    "modifiedCount": 3
  }
}
```

**Postman Test Script:**
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Users disabled", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.data).to.have.property('modifiedCount');
});
```

**Possible Errors:**
- `400 INVALID_USER_IDS`: Invalid or empty array
- `401 UNAUTHORIZED`: Missing or invalid token
- `403 FORBIDDEN`: Requires admin or superadmin role
- `429 TOO_MANY_REQUESTS`: Bulk operation rate limit (10 requests/minute)

---

## 🧪 Test Data Creation

### Create Multiple Test Users via MongoDB

Use MongoDB Compass or Mongosh to insert test data:

```javascript
// Insert multiple test users
db.users.insertMany([
  {
    name: "John Admin",
    email: "john@admin.com",
    password: "$2b$10$X9Y9h1H1H1H1H1H1H1H1H.O8jHZQJ0NqPZn3wRhGxHXhXhXhXhXh",
    role: "admin",
    status: "active",
    subscriptionStatus: "active",
    tags: ["premium"],
    preferences: { theme: "dark" },
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    name: "Jane Support",
    email: "jane@support.com",
    password: "$2b$10$X9Y9h1H1H1H1H1H1H1H1H.O8jHZQJ0NqPZn3wRhGxHXhXhXhXhXh",
    role: "support",
    status: "active",
    subscriptionStatus: "trial",
    tags: [],
    preferences: {},
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    name: "Bob User",
    email: "bob@user.com",
    password: "$2b$10$X9Y9h1H1H1H1H1H1H1H1H.O8jHZQJ0NqPZn3wRhGxHXhXhXhXhXh",
    role: "user",
    status: "active",
    subscriptionStatus: "none",
    tags: [],
    preferences: {},
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    name: "Disabled User",
    email: "disabled@test.com",
    password: "$2b$10$X9Y9h1H1H1H1H1H1H1H1H.O8jHZQJ0NqPZn3wRhGxHXhXhXhXhXh",
    role: "user",
    status: "disabled",
    subscriptionStatus: "expired",
    tags: ["suspended"],
    preferences: {},
    createdAt: new Date(),
    updatedAt: new Date()
  }
])
```

---

## 🧪 Complete Postman Test Flow

### Test Sequence

Run tests in this order:

1. ✅ **Health Check** - Verify server is running
2. ✅ **Get All Users** - Retrieve user list (save user ID)
3. ✅ **Get User By ID** - Get specific user details
4. ✅ **Update User** - Modify user information
5. ✅ **Impersonate User** - Generate impersonation token
6. ✅ **Bulk Disable Users** - Disable multiple users
7. ✅ **Delete User** - Remove user (test last)

### Collection-Level Pre-request Script

Add this to your Collection settings → Pre-request Scripts:

```javascript
// Auto-refresh token if expired (placeholder)
// You'll need to implement token refresh logic based on your auth flow
```

### Collection-Level Test Script

Add this to your Collection settings → Tests:

```javascript
// Log response time
console.log("Response Time:", pm.response.responseTime, "ms");

// Check response format
pm.test("Response is JSON", function () {
    pm.response.to.be.json;
});
```

---

## 🚀 Render Deployment Guide

### Prerequisites

1. **GitHub Repository**
   - Push your Backend code to GitHub
   - Make sure `.env` is in `.gitignore`

2. **MongoDB Atlas** (Already done ✅)
   - Your connection string is ready

### Deployment Steps

#### Step 1: Prepare for Production

1. **Update `package.json`** - Add start script:
```json
{
  "scripts": {
    "dev": "nodemon --exec ts-node src/server.ts",
    "build": "tsc",
    "start": "node dist/server.js",
    "lint": "eslint . --ext .ts",
    "test": "jest"
  }
}
```

2. **Create `render.yaml`** (optional but recommended):
```yaml
services:
  - type: web
    name: superportal-backend
    env: node
    buildCommand: npm install && npm run build
    startCommand: npm start
    envVars:
      - key: NODE_ENV
        value: production
      - key: PORT
        value: 10000
```

#### Step 2: Create Render Web Service

1. **Go to Render Dashboard**: https://render.com/
2. **Click "New +"** → **"Web Service"**
3. **Connect GitHub repository**
4. **Configure Service:**
   - **Name:** `superportal-backend`
   - **Environment:** `Node`
   - **Region:** Choose closest to you
   - **Branch:** `main` (or your branch)
   - **Root Directory:** `Backend` (if Backend is in subfolder)
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Instance Type:** Free (or choose paid plan)

#### Step 3: Add Environment Variables

In Render dashboard, add these environment variables:

```
NODE_ENV=production
PORT=10000
API_PREFIX=/api/admin

MONGODB_URI=mongodb+srv://ashutoshm_db_user:7FkMTUlQDP8mZPGt@cluster1.ptud72c.mongodb.net/NexusAi-Ind?retryWrites=true&w=majority

JWT_SECRET=generate_a_new_strong_secret_min_32_characters_for_production
JWT_EXPIRES_IN=24h
JWT_REFRESH_SECRET=generate_another_strong_secret_for_refresh_tokens
JWT_REFRESH_EXPIRES_IN=7d

BCRYPT_ROUNDS=12
ENCRYPTION_KEY=generate_exactly_32_character_key_for_aes_encryption_here

RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
RATE_LIMIT_WRITE_MAX=30
RATE_LIMIT_BULK_MAX=10
RATE_LIMIT_REFUND_MAX=5

FRONTEND_ORIGIN=https://your-frontend-domain.com

LOG_LEVEL=info
```

**🔐 Security Note:** Generate strong secrets using:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

#### Step 4: Deploy

1. Click **"Create Web Service"**
2. Render will automatically:
   - Clone your repo
   - Install dependencies
   - Build TypeScript
   - Start the server
3. Wait 3-5 minutes for deployment
4. Your API will be live at: `https://superportal-backend.onrender.com`

#### Step 5: Test Production API

Update your Postman environment:

1. Create new environment: `SuperPortal Production`
2. Set `base_url`: `https://superportal-backend.onrender.com/api/admin`
3. Generate new JWT token with production MongoDB users
4. Run all tests again

### Post-Deployment Checklist

- ✅ Health check responds correctly
- ✅ Database connection working
- ✅ CORS configured for your frontend
- ✅ Rate limiting working
- ✅ All endpoints respond correctly
- ✅ Logs accessible in Render dashboard
- ✅ Environment variables secure

### Render Free Tier Limitations

- ⚠️ Service spins down after 15 minutes of inactivity
- ⚠️ First request after spin-down takes ~30 seconds
- ⚠️ 750 hours/month free (enough for one service)
- ✅ Automatic SSL/HTTPS
- ✅ Auto-deploy on git push

### Upgrade Considerations (Paid Plan)

- **No spin-down** - Always active
- **Better performance** - More resources
- **Custom domains** - Use your own domain
- **Cost:** ~$7/month for Starter plan

---

## 🔍 Troubleshooting

### Common Issues

#### 1. 401 Unauthorized
- **Cause:** Missing or invalid token
- **Fix:** Check Authorization header format: `Bearer YOUR_TOKEN`

#### 2. 403 Forbidden
- **Cause:** User role lacks permission
- **Fix:** Check endpoint required roles vs your token's role

#### 3. 429 Too Many Requests
- **Cause:** Rate limit exceeded
- **Fix:** Wait 60 seconds or adjust rate limits

#### 4. 500 Internal Server Error
- **Cause:** Server error or MongoDB connection issue
- **Fix:** Check server logs and MongoDB connection

#### 5. Render Service Slow
- **Cause:** Free tier spin-down
- **Fix:** Wait 30 seconds or upgrade plan

---

## 📝 Quick Reference

### Rate Limits (per minute)

| Endpoint Type | Requests/Min |
|--------------|-------------|
| Read (GET) | 100 |
| Write (POST/PUT) | 30 |
| Delete | 30 |
| Bulk Operations | 10 |

### Required Roles

| Endpoint | Roles Allowed |
|----------|---------------|
| GET /users | admin, superadmin, support |
| GET /users/:id | admin, superadmin, support |
| PUT /users/:id | admin, superadmin |
| DELETE /users/:id | superadmin |
| POST /users/:id/impersonate | superadmin |
| POST /users/bulk-disable | admin, superadmin |

---

## 🎯 Next Steps

1. ✅ Test all endpoints locally
2. ✅ Create test data in MongoDB
3. ✅ Export Postman collection
4. ✅ Deploy to Render
5. ✅ Test production endpoints
6. ✅ Update frontend to use production API
7. ✅ Monitor logs and performance

---

## 📞 Support

- **Documentation Issues:** Check this guide
- **Server Logs:** Render Dashboard → Logs tab
- **MongoDB Issues:** MongoDB Atlas Dashboard
- **Postman Issues:** Check request/response in Console

---

**Last Updated:** November 19, 2025  
**Version:** 1.0.0  
**API Base (Local):** `http://localhost:3000/api/admin`  
**API Base (Production):** `https://your-app.onrender.com/api/admin`
