# 🎯 Complete Payment Flow Testing Guide

## 📋 Table of Contents
1. [Prerequisites](#prerequisites)
2. [Admin Portal Flow](#admin-portal-flow)
3. [Desktop App Flow](#desktop-app-flow)
4. [Postman Testing Guide](#postman-testing-guide)
5. [Webhook Testing](#webhook-testing)
6. [Desktop App Integration](#desktop-app-integration)
7. [Troubleshooting](#troubleshooting)

---

## ✅ Prerequisites

### 1. Environment Setup
`.env` file me ye values honi chahiye:

```env
# Server
NODE_ENV=development
PORT=3000

# Database
AZURE_COSMOS_CONNECTIONSTRING=your_connection_string

# JWT
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=24h
JWT_REFRESH_SECRET=your_refresh_secret
JWT_REFRESH_EXPIRES_IN=7d

# Stripe Keys (Test Mode)
STRIPE_SECRET_KEY=sk_test_your_secret_key_here
STRIPE_PUBLISH_KEY=pk_test_your_publish_key_here
STRIPE_WEBHOOK_SECRET=whsec_xxx (webhook testing ke baad add karenge)
```

### 2. Server Start Karo
```bash
npm run dev
```

**Expected Output:**
```
✅ MongoDB Connected
✅ Server running on port 3000
⚠️ WARNING: STRIPE_WEBHOOK_SECRET not found (normal hai - baad me add karenge)
```

### 3. Stripe Test Cards
```
✅ Success: 4242 4242 4242 4242
❌ Decline: 4000 0000 0000 0002
🔒 3D Secure: 4000 0025 0000 3155

Expiry: Any future date (e.g., 12/34)
CVV: Any 3 digits (e.g., 123)
```

---

## 🔵 Admin Portal Flow

### Step 1: Admin Login

**Endpoint:**
```http
POST http://localhost:3000/api/auth/admin/login
Content-Type: application/json

{
  "email": "admin@nexusai.com",
  "password": "Admin@1234"
}
```

**Response:**
```json
{
  "data": {
    "admin": {
      "id": "admin_id",
      "email": "admin@nexusai.com",
      "role": "super_admin"
    },
    "tokens": {
      "sessionToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    }
  }
}
```

**✅ Action:** `sessionToken` ko copy karo - ye next requests me use hoga

---

### Step 2: Create Subscription Plan

**Endpoint:**
```http
POST http://localhost:3000/api/subscriptions/plans
Authorization: Bearer <admin-sessionToken>
Content-Type: application/json

{
  "name": "Pro Plan",
  "description": "Professional plan with unlimited AI models",
  "price": 499,
  "currency": "INR",
  "billingPeriod": "monthly",
  "features": [
    "Unlimited AI Models",
    "50GB Cloud Storage",
    "Priority Support",
    "Advanced Analytics"
  ],
  "seats": 1
}
```

**Response:**
```json
{
  "data": {
    "id": "674606e1f4c8a2b3d4e5f6a7",
    "name": "Pro Plan",
    "description": "Professional plan with unlimited AI models",
    "price": 499,
    "currency": "INR",
    "billingPeriod": "monthly",
    "stripeProductId": "prod_RAbCdEfGhIjKl",
    "stripePriceId": "price_1QaBcDeFgHiJkLmN",
    "features": [...],
    "status": "active",
    "createdAt": "2025-11-26T10:30:00.000Z"
  }
}
```

**✅ Backend Action (Automatic):**
- ✅ Stripe Product create hoga
- ✅ Stripe Price create hoga (₹499/month)
- ✅ Database me plan save hoga

**✅ Verify on Stripe Dashboard:**
1. Visit: https://dashboard.stripe.com/test/products
2. Dekho: "Pro Plan" product bana hoga
3. Price: ₹4.99 (Stripe shows in smallest unit - paise)

**✅ Action:** `planId` ko save karo (e.g., `674606e1f4c8a2b3d4e5f6a7`)

---

### Step 3: View All Plans (Optional)

**Endpoint:**
```http
GET http://localhost:3000/api/subscriptions/plans
```

**Response:**
```json
{
  "data": [
    {
      "id": "674606e1f4c8a2b3d4e5f6a7",
      "name": "Pro Plan",
      "price": 499,
      "currency": "INR",
      "billingPeriod": "monthly",
      "stripeProductId": "prod_xxx",
      "stripePriceId": "price_xxx",
      "features": [...],
      "status": "active"
    }
  ]
}
```

---

## 🟢 Desktop App Flow

### Step 1: User Registration

**Endpoint:**
```http
POST http://localhost:3000/api/auth/register
Content-Type: application/json

{
  "name": "Test User",
  "email": "testuser@example.com",
  "password": "Test@1234"
}
```

**Response:**
```json
{
  "data": {
    "user": {
      "id": "674607a2b3c4d5e6f7a8b9c0",
      "name": "Test User",
      "email": "testuser@example.com",
      "role": "user",
      "onboardingPhase": "registered"
    },
    "tokens": {
      "sessionToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    },
    "subscription": {
      "status": "trial",
      "planId": null,
      "trialEndsAt": "2025-12-03T10:30:00.000Z"
    }
  }
}
```

**✅ Action:** User `sessionToken` ko save karo

---

### Step 2: Get Available Plans

**Endpoint:**
```http
GET http://localhost:3000/api/subscriptions/plans
```

**Response:**
```json
{
  "data": [
    {
      "id": "674606e1f4c8a2b3d4e5f6a7",
      "name": "Pro Plan",
      "price": 499,
      "currency": "INR",
      "billingPeriod": "monthly",
      "features": [
        "Unlimited AI Models",
        "50GB Cloud Storage",
        "Priority Support"
      ]
    }
  ]
}
```

**Desktop App Action:**
- Plans ko UI me display karo
- User ko "Buy Plan" button dikhaao

---

### Step 3: Create Checkout Session

**Endpoint:**
```http
POST http://localhost:3000/api/payments/create-checkout-session
Authorization: Bearer <user-sessionToken>
Content-Type: application/json

{
  "planId": "674606e1f4c8a2b3d4e5f6a7"
}
```

**Response:**
```json
{
  "data": {
    "checkoutUrl": "https://checkout.stripe.com/c/pay/cs_test_a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6",
    "sessionId": "cs_test_a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6",
    "message": "Open this URL in browser to complete payment"
  }
}
```

**✅ Backend Action (Automatic):**
- ✅ User ka Stripe Customer create hoga (if first time)
- ✅ Checkout session create hoga
- ✅ PaymentSession database me save hoga (status: 'pending')

**✅ Desktop App Action:**
```javascript
// Electron example
const { shell } = require('electron');
shell.openExternal(data.checkoutUrl);

// React Web example
window.open(data.checkoutUrl, '_blank');
```

---

### Step 4: User Completes Payment

**Browser me Stripe Checkout page khulega:**

1. **Card Details Enter Karo:**
   - Card: `4242 4242 4242 4242`
   - Expiry: `12/34`
   - CVV: `123`
   - Name: `Test User`

2. **Pay Button Click Karo**

3. **Stripe Processing:**
   - ✅ Payment process hoga
   - ✅ Stripe automatically webhook call karega backend ko
   - ✅ Redirect hoga: `myapp://payment-success?session_id=cs_test_xxx`

**✅ Backend Action (Automatic via Webhook):**
- ✅ PaymentSession status = 'completed'
- ✅ User ka subscription activate hoga (status: 'active')
- ✅ planId assign hoga
- ✅ nextBillingDate set hoga
- ✅ Payment record create hoga
- ✅ User ko stripeCustomerId aur stripeSubscriptionId assign hoga

---

### Step 5: Verify Subscription Status

**Desktop app deep link handle karega aur status verify karega:**

**Endpoint:**
```http
GET http://localhost:3000/api/payments/subscription-status
Authorization: Bearer <user-sessionToken>
```

**Response (Payment Success ke baad):**
```json
{
  "data": {
    "active": true,
    "subscriptionStatus": "active",
    "plan": {
      "id": "674606e1f4c8a2b3d4e5f6a7",
      "name": "Pro Plan",
      "price": 499,
      "currency": "INR",
      "billingPeriod": "monthly",
      "features": [
        "Unlimited AI Models",
        "50GB Cloud Storage",
        "Priority Support"
      ]
    },
    "nextBillingDate": "2025-12-26T10:30:00.000Z",
    "stripeSubscriptionId": "sub_1QaBcDeFgHiJkLmN",
    "user": {
      "id": "674607a2b3c4d5e6f7a8b9c0",
      "name": "Test User",
      "email": "testuser@example.com",
      "stripeCustomerId": "cus_RaBcDeFgHiJkLm"
    }
  }
}
```

**✅ Desktop App Action:**
- ✅ Premium features unlock karo
- ✅ Success message show karo: "Subscription Activated! 🎉"
- ✅ User ko dashboard redirect karo

---

## 🧪 Postman Testing Guide

### Collection Setup

**Postman Collection Structure:**

```
SuperPortal Backend
├── Admin
│   ├── 1. Admin Login
│   └── 2. Create Plan
├── User Auth
│   ├── 3. User Registration
│   └── 4. User Login
├── Plans
│   └── 5. Get All Plans
├── Payment
│   ├── 6. Create Checkout Session
│   └── 7. Verify Subscription Status
└── Webhook
    └── 8. Stripe Webhook (auto-triggered)
```

### Environment Variables (Postman)

**Create Environment: `Local Development`**

```json
{
  "baseUrl": "http://localhost:3000",
  "adminToken": "",
  "userToken": "",
  "planId": "",
  "sessionId": ""
}
```

### Complete Test Flow

#### **Test 1: Admin Login**
```http
POST {{baseUrl}}/api/auth/admin/login
Content-Type: application/json

{
  "email": "admin@nexusai.com",
  "password": "Admin@1234"
}
```

**Post-response Script:**
```javascript
if (pm.response.code === 200) {
    const response = pm.response.json();
    pm.environment.set("adminToken", response.data.tokens.sessionToken);
    console.log("✅ Admin token saved");
}
```

---

#### **Test 2: Create Plan**
```http
POST {{baseUrl}}/api/subscriptions/plans
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": "Pro Plan",
  "description": "Professional plan with unlimited features",
  "price": 499,
  "currency": "INR",
  "billingPeriod": "monthly",
  "features": [
    "Unlimited AI Models",
    "50GB Cloud Storage",
    "Priority Support"
  ],
  "seats": 1
}
```

**Post-response Script:**
```javascript
if (pm.response.code === 201) {
    const response = pm.response.json();
    pm.environment.set("planId", response.data.id);
    console.log("✅ Plan ID saved:", response.data.id);
    console.log("✅ Stripe Product ID:", response.data.stripeProductId);
    console.log("✅ Stripe Price ID:", response.data.stripePriceId);
}
```

---

#### **Test 3: User Registration**
```http
POST {{baseUrl}}/api/auth/register
Content-Type: application/json

{
  "name": "Test User",
  "email": "testuser@example.com",
  "password": "Test@1234"
}
```

**Post-response Script:**
```javascript
if (pm.response.code === 201) {
    const response = pm.response.json();
    pm.environment.set("userToken", response.data.tokens.sessionToken);
    console.log("✅ User token saved");
    console.log("✅ Trial subscription created");
}
```

---

#### **Test 4: Get Plans**
```http
GET {{baseUrl}}/api/subscriptions/plans
```

**Expected:** List of all active plans with Stripe IDs

---

#### **Test 5: Create Checkout Session**
```http
POST {{baseUrl}}/api/payments/create-checkout-session
Authorization: Bearer {{userToken}}
Content-Type: application/json

{
  "planId": "{{planId}}"
}
```

**Post-response Script:**
```javascript
if (pm.response.code === 200) {
    const response = pm.response.json();
    pm.environment.set("sessionId", response.data.sessionId);
    console.log("✅ Checkout URL:", response.data.checkoutUrl);
    console.log("🔗 Copy URL and open in browser:");
    console.log(response.data.checkoutUrl);
}
```

**Manual Action Required:**
1. Copy `checkoutUrl` from response
2. Paste in browser
3. Use test card: `4242 4242 4242 4242`
4. Complete payment

---

#### **Test 6: Verify Subscription**
```http
GET {{baseUrl}}/api/payments/subscription-status
Authorization: Bearer {{userToken}}
```

**Run this AFTER completing payment in browser**

**Expected Response:**
```json
{
  "data": {
    "active": true,
    "subscriptionStatus": "active",
    "plan": { ... },
    "nextBillingDate": "2025-12-26T10:30:00.000Z"
  }
}
```

---

## 🔗 Webhook Testing

### Option 1: Stripe CLI (Recommended)

#### Step 1: Install Stripe CLI

**Windows:**
```bash
# Using Scoop
scoop install stripe

# Or download from: https://github.com/stripe/stripe-cli/releases
```

**Mac:**
```bash
brew install stripe/stripe-cli/stripe
```

#### Step 2: Login to Stripe
```bash
stripe login
```

Browser me Stripe account se authorize karo.

#### Step 3: Forward Webhooks to Local Server
```bash
stripe listen --forward-to http://localhost:3000/api/webhook/stripe
```

**Output:**
```
> Ready! Your webhook signing secret is whsec_1234567890abcdefghijklmnop
> Listening for webhook events...
```

#### Step 4: Copy Webhook Secret

Terminal me dikhega:
```
whsec_1234567890abcdefghijklmnop
```

`.env` file me add karo:
```env
STRIPE_WEBHOOK_SECRET=whsec_1234567890abcdefghijklmnop
```

#### Step 5: Restart Server
```bash
# Ctrl+C to stop
npm run dev
```

#### Step 6: Test Payment

Ab jab bhi Stripe pe payment hoga, webhook automatically trigger hoga aur terminal me logs dikhenge:

```
🔔 Stripe Webhook Event: checkout.session.completed
✅ Checkout session completed: cs_test_xxx
✅ Subscription activated for user: 674607a2b3c4d5e6f7a8b9c0
```

---

### Option 2: ngrok (Alternative)

If Stripe CLI kaam nahi karta:

```bash
# Install ngrok
npm install -g ngrok

# Start ngrok tunnel
ngrok http 3000
```

**Output:**
```
Forwarding: https://abc123.ngrok.io -> http://localhost:3000
```

**Stripe Dashboard me webhook add karo:**
1. Visit: https://dashboard.stripe.com/test/webhooks
2. Click "Add endpoint"
3. URL: `https://abc123.ngrok.io/api/webhook/stripe`
4. Events select karo:
   - `checkout.session.completed`
   - `invoice.payment_succeeded`
   - `payment_intent.payment_failed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
5. Copy "Signing secret" → `.env` me add karo

---

## 💻 Desktop App Integration

### Electron App Example

```javascript
// main.js

const { app, BrowserWindow, shell, ipcMain } = require('electron');
const axios = require('axios');

let mainWindow;

// Deep link protocol register karo
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('myapp', process.execPath, [process.argv[1]]);
  }
} else {
  app.setAsDefaultProtocolClient('myapp');
}

// Payment success deep link handle karo
app.on('open-url', (event, url) => {
  event.preventDefault();
  
  if (url.startsWith('myapp://payment-success')) {
    const urlObj = new URL(url);
    const sessionId = urlObj.searchParams.get('session_id');
    
    console.log('✅ Payment redirect received:', sessionId);
    
    // Subscription status verify karo
    verifySubscriptionStatus();
  } else if (url.startsWith('myapp://payment-cancel')) {
    console.log('❌ Payment cancelled');
    mainWindow.webContents.send('payment-cancelled');
  }
});

// IPC: Buy plan request
ipcMain.handle('buy-plan', async (event, planId) => {
  try {
    const token = getStoredToken(); // Your token storage logic
    
    const response = await axios.post(
      'http://localhost:3000/api/payments/create-checkout-session',
      { planId },
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    const { checkoutUrl } = response.data.data;
    
    // Open Stripe checkout in system browser
    shell.openExternal(checkoutUrl);
    
    return { success: true };
  } catch (error) {
    console.error('Checkout error:', error);
    return { success: false, error: error.message };
  }
});

// Subscription status verify karo
async function verifySubscriptionStatus() {
  try {
    const token = getStoredToken();
    
    const response = await axios.get(
      'http://localhost:3000/api/payments/subscription-status',
      {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      }
    );
    
    const { active, subscriptionStatus, plan } = response.data.data;
    
    if (active && subscriptionStatus === 'active') {
      console.log('✅ Subscription activated:', plan.name);
      
      // Renderer process ko notify karo
      mainWindow.webContents.send('subscription-activated', {
        plan: plan,
        message: 'Premium features unlocked!'
      });
    }
  } catch (error) {
    console.error('Status verification error:', error);
  }
}

// App ready
app.whenReady().then(() => {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });
  
  mainWindow.loadFile('index.html');
});
```

### React Component Example

```jsx
// PlanSelection.jsx

import React, { useState, useEffect } from 'react';
import axios from 'axios';

const { ipcRenderer } = window.require('electron');

function PlanSelection() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);

  // Plans fetch karo
  useEffect(() => {
    fetchPlans();
    
    // Payment success listener
    ipcRenderer.on('subscription-activated', (event, data) => {
      alert(`🎉 ${data.message}\nPlan: ${data.plan.name}`);
      window.location.href = '/dashboard';
    });
    
    ipcRenderer.on('payment-cancelled', () => {
      alert('❌ Payment cancelled');
      setLoading(false);
    });
    
    return () => {
      ipcRenderer.removeAllListeners('subscription-activated');
      ipcRenderer.removeAllListeners('payment-cancelled');
    };
  }, []);

  const fetchPlans = async () => {
    try {
      const response = await axios.get('http://localhost:3000/api/subscriptions/plans');
      setPlans(response.data.data);
    } catch (error) {
      console.error('Failed to fetch plans:', error);
    }
  };

  const handleBuyPlan = async (planId) => {
    setLoading(true);
    
    try {
      const result = await ipcRenderer.invoke('buy-plan', planId);
      
      if (result.success) {
        console.log('✅ Checkout session created, opening browser...');
        // Stripe checkout browser me khul gaya
        // Ab payment complete hone ka wait karo
      } else {
        alert('Failed to create checkout session');
        setLoading(false);
      }
    } catch (error) {
      console.error('Buy plan error:', error);
      alert('Something went wrong');
      setLoading(false);
    }
  };

  return (
    <div className="plan-selection">
      <h1>Choose Your Plan</h1>
      
      <div className="plans-grid">
        {plans.map(plan => (
          <div key={plan.id} className="plan-card">
            <h2>{plan.name}</h2>
            <p className="price">
              ₹{plan.price}
              <span>/{plan.billingPeriod}</span>
            </p>
            
            <ul className="features">
              {plan.features.map((feature, idx) => (
                <li key={idx}>✅ {feature}</li>
              ))}
            </ul>
            
            <button 
              onClick={() => handleBuyPlan(plan.id)}
              disabled={loading}
              className="buy-button"
            >
              {loading ? 'Processing...' : 'Buy Now'}
            </button>
          </div>
        ))}
      </div>
      
      {loading && (
        <div className="loading-overlay">
          <p>Opening Stripe checkout...</p>
          <p>Complete payment in your browser</p>
        </div>
      )}
    </div>
  );
}

export default PlanSelection;
```

---

## 🔍 Troubleshooting

### Issue 1: Webhook Not Received

**Symptoms:**
- Payment complete ho gaya but subscription activate nahi hua
- Terminal me webhook logs nahi dikhe

**Solution:**
```bash
# Check Stripe CLI running hai ya nahi
stripe listen --forward-to http://localhost:3000/api/webhook/stripe

# Check .env me STRIPE_WEBHOOK_SECRET hai ya nahi
# Check server restart kiya hai ya nahi

# Manually trigger test webhook:
stripe trigger checkout.session.completed
```

---

### Issue 2: Subscription Status Not Active

**Symptoms:**
- Payment successful but status API me `active: false` dikha raha

**Solution:**
```bash
# Database check karo
# MongoDB Compass me:
# 1. subscriptions collection me user ka record dekho
# 2. Status 'active' hona chahiye
# 3. planId null nahi hona chahiye

# Backend logs dekho:
# Terminal me "✅ Subscription activated" message aana chahiye

# Retry status check:
GET http://localhost:3000/api/payments/subscription-status
```

---

### Issue 3: Checkout URL Not Opening

**Symptoms:**
- Desktop app checkout URL open nahi kar raha

**Solution:**
```javascript
// Electron me shell.openExternal use karo:
const { shell } = require('electron');
shell.openExternal(checkoutUrl);

// Browser me new tab use karo:
window.open(checkoutUrl, '_blank');
```

---

### Issue 4: Deep Link Not Working

**Symptoms:**
- Payment successful but redirect nahi hua

**Solution:**

**Windows Registry:**
```reg
Windows Registry Editor Version 5.00

[HKEY_CLASSES_ROOT\myapp]
@="URL:myapp Protocol"
"URL Protocol"=""

[HKEY_CLASSES_ROOT\myapp\shell\open\command]
@="\"C:\\Path\\To\\Your\\App.exe\" \"%1\""
```

**Electron Code:**
```javascript
// main.js me add karo
app.setAsDefaultProtocolClient('myapp');

// Test karo
app.on('open-url', (event, url) => {
  console.log('Deep link received:', url);
});
```

---

## 📊 Testing Checklist

### ✅ Pre-Testing Checklist

- [ ] `.env` file me all keys present hain
- [ ] MongoDB connected hai
- [ ] Server running hai (`npm run dev`)
- [ ] Stripe CLI running hai (for webhook testing)
- [ ] Postman collection ready hai

---

### ✅ Admin Flow Testing

- [ ] Admin login successful
- [ ] Plan create successful
- [ ] Stripe Product visible in dashboard
- [ ] Stripe Price correct (₹4.99 for 499)
- [ ] Plan ID saved

---

### ✅ User Flow Testing

- [ ] User registration successful
- [ ] Trial subscription created
- [ ] Plans list visible
- [ ] Checkout session created
- [ ] Checkout URL opens in browser
- [ ] Payment successful with test card
- [ ] Webhook received in terminal
- [ ] Subscription activated
- [ ] Status API shows active=true

---

### ✅ Stripe Dashboard Verification

- [ ] Product created: https://dashboard.stripe.com/test/products
- [ ] Customer created: https://dashboard.stripe.com/test/customers
- [ ] Payment successful: https://dashboard.stripe.com/test/payments
- [ ] Subscription active: https://dashboard.stripe.com/test/subscriptions
- [ ] Webhook delivered: https://dashboard.stripe.com/test/webhooks

---

## 🎯 Quick Reference

### Important URLs

| Resource | URL |
|----------|-----|
| Stripe Dashboard | https://dashboard.stripe.com/test |
| Products | https://dashboard.stripe.com/test/products |
| Payments | https://dashboard.stripe.com/test/payments |
| Webhooks | https://dashboard.stripe.com/test/webhooks |
| API Logs | https://dashboard.stripe.com/test/logs |

---

### Test Cards

| Card Number | Type | Result |
|-------------|------|--------|
| 4242 4242 4242 4242 | Visa | ✅ Success |
| 4000 0000 0000 0002 | Visa | ❌ Declined |
| 4000 0025 0000 3155 | Visa | 🔒 3D Secure |
| 5555 5555 5555 4444 | Mastercard | ✅ Success |

---

### Backend Endpoints

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `/api/auth/admin/login` | POST | ❌ | Admin login |
| `/api/subscriptions/plans` | POST | ✅ Admin | Create plan |
| `/api/subscriptions/plans` | GET | ❌ | List plans |
| `/api/auth/register` | POST | ❌ | User registration |
| `/api/payments/create-checkout-session` | POST | ✅ User | Create checkout |
| `/api/payments/subscription-status` | GET | ✅ User | Verify status |
| `/api/webhook/stripe` | POST | ❌ | Stripe webhook |

---

## 🚀 Production Deployment

### Environment Variables (Production)

```env
NODE_ENV=production
PORT=3000

# Production Database
AZURE_COSMOS_CONNECTIONSTRING=mongodb+srv://prod_user:password@cluster.mongodb.net/

# Production Stripe Keys
STRIPE_SECRET_KEY=sk_live_xxx
STRIPE_PUBLISH_KEY=pk_live_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx (production webhook secret)
```

### Stripe Webhook Setup (Production)

1. Go to: https://dashboard.stripe.com/webhooks
2. Click "Add endpoint"
3. URL: `https://your-backend.azurewebsites.net/api/webhook/stripe`
4. Events:
   - `checkout.session.completed`
   - `invoice.payment_succeeded`
   - `payment_intent.payment_failed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
5. Copy signing secret → Add to Azure App Service Configuration

---

## 📝 Summary

### Complete Flow Overview

```
Admin Portal:
1. Admin login
2. Create plan → Stripe Product + Price created
3. Plan saved in database

Desktop App:
4. User registration → Trial subscription created
5. User sees plans list
6. User clicks "Buy Plan"
7. Backend creates checkout session
8. Desktop app opens Stripe URL in browser
9. User completes payment with card
10. Stripe webhook → Backend activates subscription
11. Desktop app verifies status → Unlocks features ✅
```

---

**Is guide ko follow karo step-by-step aur koi bhi problem aaye to terminal logs aur Stripe dashboard check karo!** 🎊
