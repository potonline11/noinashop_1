import { initializeApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User, signOut } from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/drive.file');

// Cache the access token in memory
let cachedAccessToken: string | null = null;
let isSigningIn = false;

// Initialize auth state listener. Call this on app load.
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // Try to check if we can restore from sessionStorage if needed, or trigger failure to require login
        // But the skill explicitly asks: "Do NOT store the access token in localStorage or sessionStorage. Keep in-memory"
        // So we will trigger failure to show login, unless we already have the token cached in memory.
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Sign in with Google
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Google Auth');
    }

    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Sign in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

// Manually set access token (for manual dev bypass/token paste)
export const setManualAccessToken = (token: string) => {
  cachedAccessToken = token;
};

// Get current access token
export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

// Sign out
export const logout = async () => {
  await signOut(auth);
  cachedAccessToken = null;
};

/**
 * Parses Google Sheets URL to extract the spreadsheet ID.
 * Supports standard URLs like https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit#gid=0
 */
export const validateSpreadsheetId = (url: string): string | null => {
  if (!url) return null;
  const regex = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/;
  const matches = url.match(regex);
  return matches ? matches[1] : null;
};

/**
 * Fetches details of a Google Spreadsheet
 */
export const fetchSpreadsheetDetails = async (token: string, spreadsheetId: string) => {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || `Failed to fetch spreadsheet (${response.status})`);
  }

  return response.json();
};

/**
 * Creates a new spreadsheet with default columns
 */
export const createNewSpreadsheet = async (token: string, title: string): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> => {
  // 1. Create the spreadsheet
  const response = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: title || 'Noinashop Sales Sync',
      },
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || `Failed to create spreadsheet (${response.status})`);
  }

  const data = await response.json();
  const spreadsheetId = data.spreadsheetId;
  const spreadsheetUrl = data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // 2. Initialize it with headers
  try {
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Sheet1!A1:append?valueInputOption=USER_ENTERED`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range: 'Sheet1!A1',
        majorDimension: 'ROWS',
        values: [
          ['วันที่-เวลา (Timestamp)', 'รหัสสั่งซื้อ (Order ID)', 'ชื่อสินค้า (Product Name)', 'จำนวน (Quantity)', 'ราคาต่อชิ้น (Price per Unit)', 'ราคาสุทธิ (Total Price)', 'ชื่อลูกค้า (Customer Name)', 'ลิงก์สปอนเซอร์ (Sponsor Link)', 'สถานะสั่งซื้อ (Order Status)']
        ],
      }),
    });
  } catch (appendErr) {
    console.error('Failed to append headers to sheet:', appendErr);
    // Continue anyway as the sheet is created
  }

  return { spreadsheetId, spreadsheetUrl };
};

/**
 * Adds a dummy order record to show integration works 100%
 */
export const addDummyOrderRecord = async (token: string, spreadsheetId: string, sheetName: string = 'Sheet1') => {
  const timestamp = new Date().toLocaleString('th-TH');
  const orderId = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
  const products = ['คอลลาเจนพรีเมี่ยม ซิงค์+', 'เวย์โปรตีนไอโซเลท ช็อกโกแลต', 'วิตามินซีคอมเพล็กซ์ 1000mg', 'เซรั่มบำรุงผิวหน้าไฮยา 3D'];
  const chosenProduct = products[Math.floor(Math.random() * products.length)];
  const qty = Math.floor(Math.random() * 3) + 1;
  const pricePerUnit = chosenProduct.includes('คอลลาเจน') ? 590 : chosenProduct.includes('เวย์โปรตีน') ? 1290 : chosenProduct.includes('วิตามิน') ? 350 : 490;
  const totalPrice = pricePerUnit * qty;
  const customers = ['สมชาย ใจดี', 'สมศรี รักเรียน', 'มงคล มีสุข', 'ปิยะวรรณ เก่งการค้า'];
  const customerName = customers[Math.floor(Math.random() * customers.length)];
  const sponsorLink = 'https://www.noinashop.business/?ref=m11_42';
  const status = 'ชำระเงินสำเร็จ (Paid)';

  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${sheetName}!A1:append?valueInputOption=USER_ENTERED`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      range: `${sheetName}!A1`,
      majorDimension: 'ROWS',
      values: [
        [timestamp, orderId, chosenProduct, qty, pricePerUnit, totalPrice, customerName, sponsorLink, status]
      ],
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || 'Failed to append dummy order');
  }

  return response.json();
};

/**
 * Fetch rows from Google Sheet to display in visual dashboard
 */
export const fetchSheetRows = async (token: string, spreadsheetId: string, range: string = 'Sheet1!A1:I100') => {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || 'Failed to fetch rows');
  }

  const data = await response.json();
  return data.values || [];
};
