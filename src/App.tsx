/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  FileSpreadsheet, 
  Copy, 
  LogOut, 
  ExternalLink, 
  Lock, 
  ShieldCheck, 
  PlusCircle, 
  Sparkles, 
  Trash2, 
  HelpCircle, 
  Send, 
  Database,
  Check,
  UserCheck,
  TrendingUp,
  Award,
  DollarSign
} from 'lucide-react';
import { User } from 'firebase/auth';
import { 
  initAuth, 
  googleSignIn, 
  logout, 
  setManualAccessToken, 
  getAccessToken, 
  validateSpreadsheetId, 
  fetchSpreadsheetDetails, 
  createNewSpreadsheet, 
  addDummyOrderRecord,
  fetchSheetRows
} from './googleAuth';

export default function App() {
  // Authentication states
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string>('');
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [manualTokenInput, setManualTokenInput] = useState<string>('');
  const [authStatusText, setAuthStatusText] = useState<string>('ไม่ได้ล็อกอิน (ยังไม่เชื่อมต่อ)');

  // Spreadsheet states
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string>('');
  const [spreadsheetId, setSpreadsheetId] = useState<string>('');
  const [sheetDetails, setSheetDetails] = useState<any | null>(null);
  const [selectedSheetName, setSelectedSheetName] = useState<string>('Sheet1');
  const [sheetRows, setSheetRows] = useState<any[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSuccess, setSyncSuccess] = useState<boolean>(false);
  const [isCreatingSheet, setIsCreatingSheet] = useState<boolean>(false);
  const [isAddingOrder, setIsAddingOrder] = useState<boolean>(false);

  // Stats states (interactive!)
  const [stats, setStats] = useState({
    personalSales: 0,
    teamSales: 0,
    managementFee: 0
  });

  // UI feedback states
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedToken, setCopiedToken] = useState<boolean>(false);
  const [showErrorCard, setShowErrorCard] = useState<boolean>(false);
  const [errorCardMsg, setErrorCardMsg] = useState<string>('');

  const referralLink = 'https://www.noinashop.business/?ref=m11_42';

  // Load configuration from localStorage on mount
  useEffect(() => {
    const savedUrl = localStorage.getItem('noinashop_sheet_url') || '';
    const savedSheetName = localStorage.getItem('noinashop_selected_sheet') || 'Sheet1';
    const savedStats = localStorage.getItem('noinashop_stats');

    if (savedUrl) {
      setSpreadsheetUrl(savedUrl);
      const id = validateSpreadsheetId(savedUrl);
      if (id) setSpreadsheetId(id);
    }
    if (savedSheetName) {
      setSelectedSheetName(savedSheetName);
    }
    if (savedStats) {
      try {
        setStats(JSON.parse(savedStats));
      } catch (e) {
        // use default
      }
    }

    // Initialize Auth state
    initAuth(
      (currentUser, accessToken) => {
        setUser(currentUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setAuthStatusText(`บัญชี Google: ${currentUser.email}`);
        // If there is an existing spreadsheet URL, try to sync it
        if (savedUrl) {
          syncSpreadsheet(accessToken, savedUrl, savedSheetName);
        }
      },
      () => {
        // Failure or signed out
        setUser(null);
        setToken('');
        setNeedsAuth(true);
        setAuthStatusText('ไม่ได้ล็อกอิน (ยังไม่เชื่อมต่อ)');
      }
    );
  }, []);

  // Sync spreadsheet details and records
  const syncSpreadsheet = async (authToken: string, url: string, activeSheet: string = 'Sheet1') => {
    if (!authToken) return;
    const id = validateSpreadsheetId(url);
    if (!id) {
      setSyncError('รูปแบบ URL สเปรดชีตไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
      return;
    }

    setIsSyncing(true);
    setSyncError(null);
    setSyncSuccess(false);

    try {
      setSpreadsheetId(id);
      const details = await fetchSpreadsheetDetails(authToken, id);
      setSheetDetails(details);

      // Verify if our activeSheet name exists, if not choose the first sheet
      const sheetsList = details.sheets || [];
      const sheetNames = sheetsList.map((s: any) => s.properties?.title);
      let sheetToFetch = activeSheet;
      if (!sheetNames.includes(activeSheet) && sheetNames.length > 0) {
        sheetToFetch = sheetNames[0];
        setSelectedSheetName(sheetToFetch);
        localStorage.setItem('noinashop_selected_sheet', sheetToFetch);
      }

      // Fetch rows for display
      const rows = await fetchSheetRows(authToken, id, `${sheetToFetch}!A1:I100`);
      setSheetRows(rows);
      setSyncSuccess(true);
      setShowErrorCard(false);

      // Save URL to localStorage
      localStorage.setItem('noinashop_sheet_url', url);
    } catch (err: any) {
      console.error('Error syncing spreadsheet:', err);
      setSyncError(err.message || 'ไม่สามารถเชื่อมต่อกับสเปรดชีตได้ โปรดตรวจสอบสิทธิ์การเข้าถึงไฟล์');
      setSheetDetails(null);
      setSheetRows([]);
      
      // Show error card
      setErrorCardMsg(err.message || 'โปรดตรวจสอบว่าสเปรดชีตมีอยู่จริง และบัญชีของคุณมีสิทธิ์เข้าถึงหรือเป็นเจ้าของไฟล์');
      setShowErrorCard(true);
    } finally {
      setIsSyncing(false);
    }
  };

  // Google Sign In
  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setSyncError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
        setAuthStatusText(`บัญชี Google: ${result.user.email}`);
        
        // Sync spreadsheet if URL already entered
        if (spreadsheetUrl) {
          await syncSpreadsheet(result.accessToken, spreadsheetUrl, selectedSheetName);
        }
      }
    } catch (err: any) {
      console.error('Login failed:', err);
      setSyncError(err.message || 'การเข้าสู่ระบบล้มเหลว โปรดลองใหม่อีกครั้ง');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Manual Token Verification (Developer Bypass)
  const handleManualTokenSubmit = async () => {
    if (!manualTokenInput.trim()) return;
    setIsLoggingIn(true);
    setSyncError(null);
    try {
      setManualAccessToken(manualTokenInput);
      setToken(manualTokenInput);
      setNeedsAuth(false);
      setUser({
        email: 'oauth-token@manually-pasted.local',
        displayName: 'นักพัฒนา (Manual Token)',
        photoURL: null
      } as any);
      setAuthStatusText('เชื่อมต่อด้วยรหัสผ่านสำรอง (Manual Access Token)');

      if (spreadsheetUrl) {
        await syncSpreadsheet(manualTokenInput, spreadsheetUrl, selectedSheetName);
      } else {
        setSyncSuccess(true);
      }
    } catch (err: any) {
      setSyncError('โทเค็นไม่ถูกต้องหรือหมดอายุการใช้งาน');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Disconnect account
  const handleDisconnect = async () => {
    const confirmed = window.confirm('คุณต้องการตัดสัญญาณเชื่อมโยงบัญชีและสเปรดชีตนี้ใช่หรือไม่?');
    if (!confirmed) return;

    try {
      await logout();
    } catch (e) {
      // safe fallback
    }
    setUser(null);
    setToken('');
    setNeedsAuth(true);
    setAuthStatusText('ไม่ได้ล็อกอิน (ยังไม่เชื่อมต่อ)');
    setSheetDetails(null);
    setSheetRows([]);
    setSyncSuccess(false);
    setSyncError(null);
    setShowErrorCard(false);
  };

  // Create new spreadsheet automatically on user's drive
  const handleCreateNewSheet = async () => {
    const activeToken = token || getAccessToken();
    if (!activeToken) {
      alert('กรุณาเข้าสู่ระบบด้วย Google หรือระบุ Token ก่อนดำเนินการสร้างสเปรดชีต');
      return;
    }

    setIsCreatingSheet(true);
    setSyncError(null);
    setShowErrorCard(false);

    try {
      const { spreadsheetUrl: newUrl, spreadsheetId: newId } = await createNewSpreadsheet(activeToken, 'Noinashop Sales Database');
      setSpreadsheetUrl(newUrl);
      setSpreadsheetId(newId);
      
      // Auto-sync the newly created sheet
      await syncSpreadsheet(activeToken, newUrl, 'Sheet1');
      alert('สร้างสเปรดชีตใหม่บน Google Drive ของคุณและเชื่อมต่อเรียบร้อยแล้ว! ✨');
    } catch (err: any) {
      console.error('Failed to create sheet:', err);
      setErrorCardMsg(err.message || 'สิทธิ์ API ไม่เพียงพอ หรือ Google Token หมดอายุ โปรดล็อกอินใหม่อีกครั้ง');
      setShowErrorCard(true);
    } finally {
      setIsCreatingSheet(false);
    }
  };

  // Simulate incoming sales order from real domain (noinashop) and sync to sheet
  const handleSimulateOrder = async () => {
    const activeToken = token || getAccessToken();
    if (!activeToken) {
      alert('กรุณาเข้าสู่ระบบเพื่อจำลองการส่งข้อมูลคำสั่งซื้อ');
      return;
    }
    if (!spreadsheetId) {
      alert('กรุณาเชื่อมโยง Google Sheet ก่อนส่งข้อมูลทดสอบ');
      return;
    }

    setIsAddingOrder(true);
    try {
      await addDummyOrderRecord(activeToken, spreadsheetId, selectedSheetName);
      
      // Reload spreadsheet data
      await syncSpreadsheet(activeToken, spreadsheetUrl, selectedSheetName);

      // Increment interactive stats based on order simulation!
      const mockOrderPrice = 1000 + Math.floor(Math.random() * 2000);
      const updatedStats = {
        personalSales: stats.personalSales + mockOrderPrice,
        teamSales: stats.teamSales + mockOrderPrice,
        managementFee: stats.managementFee + Math.round(mockOrderPrice * 0.05)
      };
      setStats(updatedStats);
      localStorage.setItem('noinashop_stats', JSON.stringify(updatedStats));

      alert(`บันทึกคำสั่งซื้อจำลองเรียบร้อย! ข้อมูลถูกซิงค์ไปยังแถวใหม่ของสเปรดชีต Google Sheet เรียบร้อยแล้ว 🚀 (อัปเดตยอดขาย +฿${mockOrderPrice.toLocaleString()})`);
    } catch (err: any) {
      alert(`ไม่สามารถบันทึกข้อมูลได้: ${err.message || 'โปรดตรวจสอบความถูกต้องของสเปรดชีต'}`);
    } finally {
      setIsAddingOrder(false);
    }
  };

  // Clear cache and products
  const handleClearCache = () => {
    const confirmed = window.confirm('คุณต้องการล้างแคชข้อมูลสเปรดชีตและยอดขายทั้งหมดเพื่อเริ่มระบบใหม่ใช่หรือไม่?');
    if (!confirmed) return;

    localStorage.removeItem('noinashop_sheet_url');
    localStorage.removeItem('noinashop_selected_sheet');
    localStorage.removeItem('noinashop_stats');
    
    setSpreadsheetUrl('');
    setSpreadsheetId('');
    setSheetDetails(null);
    setSheetRows([]);
    setSyncSuccess(false);
    setStats({
      personalSales: 0,
      teamSales: 0,
      managementFee: 0
    });
    alert('ล้างแคชของระบบเรียบร้อยแล้ว!');
  };

  // Copy referral link to clipboard
  const handleCopyReferral = () => {
    navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Copy access token to clipboard
  const handleCopyToken = () => {
    if (!token) return;
    navigator.clipboard.writeText(token);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#070a13] text-gray-100 selection:bg-emerald-500 selection:text-white">
      {/* Upper Top Status Bar (Stats Row) */}
      <div className="bg-[#0f1422] border-b border-gray-800 py-3.5 px-4 md:px-8">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row justify-between items-center gap-4">
          
          {/* Thai Personal Stats indicators */}
          <div className="flex flex-wrap items-center justify-center gap-6 text-sm">
            <div className="flex items-center gap-2 bg-[#141b2d] px-3.5 py-1.5 rounded-lg border border-gray-800">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span className="text-gray-400">สถิติส่วนตัวของคุณ:</span>
              <span className="text-gray-400 font-medium">ยอดขายส่วนตน:</span>
              <span className="text-emerald-400 font-bold font-mono">฿{stats.personalSales.toLocaleString()}</span>
            </div>
            
            <div className="flex items-center gap-2 bg-[#141b2d] px-3.5 py-1.5 rounded-lg border border-gray-800">
              <Award className="w-4 h-4 text-sky-400" />
              <span className="text-gray-400">ยอดทีมสปอนเซอร์:</span>
              <span className="text-sky-400 font-bold font-mono">฿{stats.teamSales.toLocaleString()}</span>
            </div>

            <div className="flex items-center gap-2 bg-[#141b2d] px-3.5 py-1.5 rounded-lg border border-gray-800">
              <DollarSign className="w-4 h-4 text-purple-400" />
              <span className="text-gray-400">ค่าบริหารสายงานสะสม:</span>
              <span className="text-purple-400 font-bold font-mono">฿{stats.managementFee.toLocaleString()}</span>
            </div>
          </div>

          {/* Share/Sponsor Referral link element */}
          <div className="flex items-center gap-2.5 w-full lg:w-auto justify-center lg:justify-end">
            <span className="text-xs text-gray-400 flex items-center gap-1.5">
              <PlusCircle className="w-3.5 h-3.5 text-emerald-500" />
              ลิงก์สปอนเซอร์แนะนำของคุณ:
            </span>
            <div className="flex items-center bg-[#17223b] rounded-lg overflow-hidden border border-emerald-500/30 w-full max-w-sm lg:w-64">
              <input 
                type="text" 
                readOnly 
                value={referralLink} 
                className="bg-transparent px-3 py-1.5 text-xs text-emerald-300 font-mono focus:outline-none w-full"
              />
              <button 
                onClick={handleCopyReferral}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs transition duration-150 flex items-center justify-center shrink-0 cursor-pointer"
                title="คัดลอกลิงก์"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 animate-scale" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8">
        
        {/* Header Applet Title */}
        <div className="mb-8 text-center md:text-left flex flex-col md:flex-row items-center justify-between gap-4">
          <div>
            <div className="flex items-center justify-center md:justify-start gap-3 mb-1">
              <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-400 border border-emerald-500/20">
                <FileSpreadsheet className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                  ระบบเชื่อมต่อ Google Sheet สำหรับโดเมนจริง
                  <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                    Online
                  </span>
                </h1>
                <p className="text-xs text-gray-400 mt-0.5">
                  เชื่อมโยงและส่งข้อมูลคำสั่งซื้อจากโดเมนของคุณเข้าสู่ตาราง Google Sheet โดยตรงเพื่อความปลอดภัยและไร้กังวล
                </p>
              </div>
            </div>
          </div>
          
          <div className="text-xs text-gray-500 bg-[#101424] px-4 py-2 rounded-lg border border-gray-800">
            โดเมนของคุณ: <span className="text-emerald-400 font-mono">noinashop.business</span>
          </div>
        </div>

        {/* 2-Column Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* COLUMN 1: SECURITY & AUTH (5 COLS) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#0f1422] rounded-xl border border-gray-800 overflow-hidden shadow-xl" id="auth_status_card">
              
              {/* Card Header */}
              <div className="bg-[#141b2d] px-5 py-4 border-b border-gray-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="text-[10px] uppercase tracking-wider font-semibold bg-blue-500/15 text-blue-400 px-2.5 py-0.5 rounded border border-blue-500/20">
                    AUTH
                  </span>
                  <h2 className="font-bold text-gray-200 text-sm">การรักษาความปลอดภัย (AUTH)</h2>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-gray-400">
                  <Lock className="w-3.5 h-3.5" />
                  <span>ความปลอดภัยสูงสุด</span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 space-y-5">
                
                {/* Auth status box */}
                <div className="bg-[#172033] p-4 rounded-xl border border-gray-800/80">
                  <span className="text-xs text-gray-400 block mb-1">สถานะบัญชีการล็อกอิน</span>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className={`w-2.5 h-2.5 rounded-full ${token ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'bg-rose-500 animate-pulse'}`}></div>
                      <span className="text-sm font-semibold text-gray-200 truncate max-w-[240px]">
                        {user?.displayName || 'นักพัฒนา (Manual Token)'}
                      </span>
                    </div>
                    {token && (
                      <span className="text-[10px] text-emerald-400 font-mono bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                        เชื่อมต่อแล้ว
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-gray-400 mt-1.5 select-all break-all">
                    {authStatusText}
                  </p>
                </div>

                {/* Main Auth Button Block */}
                {!token ? (
                  <div className="space-y-4">
                    <p className="text-xs text-gray-400 leading-relaxed">
                      โปรดล็อกอินด้วย Google เพื่อขออนุญาตสิทธิ์เข้าถึง Google Sheets และ Drive เพื่อเริ่มต้นใช้งานเชื่อมต่อระบบ
                    </p>
                    
                    <button 
                      onClick={handleGoogleSignIn}
                      disabled={isLoggingIn}
                      className="gsi-material-button w-full shadow-md py-5 font-medium transition duration-150 transform hover:-translate-y-0.5 border-gray-300"
                    >
                      <div className="gsi-material-button-content-wrapper">
                        <div className="gsi-material-button-icon">
                          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                            <path fill="none" d="M0 0h48v48H0z"></path>
                          </svg>
                        </div>
                        <span className="gsi-material-button-contents">เชื่อมโยงบัญชี Google Sheets</span>
                      </div>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Authorized badge */}
                    <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2 rounded-lg text-emerald-400 text-xs">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>สิทธิ์การเชื่อมต่อ API ของท่านได้รับการอนุญาตแล้ว</span>
                    </div>

                    {/* Access Token display box */}
                    <div>
                      <label className="text-xs text-gray-400 block mb-1.5 font-medium">
                        รหัส Token สิทธิ์รับเข้าใช้ (คัดลอกส่วนตัวเพื่อเก็บสำรอง)
                      </label>
                      <div className="relative">
                        <textarea 
                          readOnly 
                          value={token} 
                          className="w-full bg-[#121726] border border-gray-800 rounded-lg p-3 text-xs font-mono text-gray-300 h-20 select-all focus:outline-none focus:border-gray-700 leading-relaxed pr-10"
                        />
                        <button 
                          onClick={handleCopyToken}
                          className="absolute right-2.5 top-2.5 p-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white rounded transition duration-150"
                          title="คัดลอกโทเค็น"
                        >
                          {copiedToken ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* Disconnect action button */}
                    <button 
                      onClick={handleDisconnect}
                      className="w-full flex items-center justify-center gap-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-400 py-2.5 rounded-lg text-xs font-semibold transition duration-150 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      ตัดสัญญาณการเชื่อมโยงออก (Disconnect Account)
                    </button>
                  </div>
                )}

                {/* Separator */}
                <div className="relative flex items-center py-2">
                  <div className="flex-grow border-t border-gray-800/80"></div>
                  <span className="flex-shrink mx-3 text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                    นักพัฒนา / Manual Setup
                  </span>
                  <div className="flex-grow border-t border-gray-800/80"></div>
                </div>

                {/* Developer / Manual Access Token block */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-gray-300 font-semibold block">
                      ป้อนรหัส OAuth Access Token ด้วยตนเอง
                    </label>
                    <span className="text-[9px] bg-amber-500/15 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded uppercase font-bold">
                      Manual Input
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 leading-normal">
                    หากระบบเชื่อมต่อแบบป๊อปอัปมีข้อจำกัดด้านความปลอดภัยของเบราว์เซอร์ ท่านสามารถคัดลอกรหัสเข้าใช้มาป้อนโดยตรงได้ที่นี่
                  </p>
                  
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      placeholder="วางรหัส OAuth Access Token ของคุณ..." 
                      value={manualTokenInput}
                      onChange={(e) => setManualTokenInput(e.target.value)}
                      className="bg-[#121726] border border-gray-800 rounded-lg px-3.5 py-2 text-xs font-mono text-gray-300 placeholder-gray-600 focus:outline-none focus:border-gray-700 w-full"
                    />
                    <button 
                      onClick={handleManualTokenSubmit}
                      disabled={isLoggingIn || !manualTokenInput.trim()}
                      className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 disabled:text-gray-600 text-white font-semibold text-xs px-4 py-2.5 rounded-lg transition duration-150 cursor-pointer shrink-0"
                    >
                      กรอกอนุญาตสิทธิ์
                    </button>
                  </div>
                </div>

              </div>
            </div>
            
            {/* API Status info block */}
            <div className="bg-[#0f1422] rounded-xl border border-gray-800 p-4 text-xs space-y-2 text-gray-400">
              <span className="font-semibold text-gray-300 block">ข้อมูลสิทธิ์ความปลอดภัยที่ใช้งาน:</span>
              <ul className="list-disc list-inside space-y-1 font-mono text-[11px]">
                <li><span className="text-emerald-400">spreadsheets</span>: เพื่อสร้าง อ่าน และเขียนตารางข้อมูลยอดขาย</li>
                <li><span className="text-emerald-400">drive.file</span>: เพื่อสร้างสเปรดชีตใหม่ภายใน Drive ของคุณ</li>
              </ul>
              <div className="pt-2 border-t border-gray-800 flex items-center gap-1.5 text-amber-400/80 text-[11px]">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                <span>การเชื่อมโยงทำงานฝั่ง Client ปลอดภัยสูงสุด 100% ไม่ส่งข้อมูลส่วนตัวออกนอกระบบ</span>
              </div>
            </div>

          </div>

          {/* COLUMN 2: DOCUMENT SELECTION (7 COLS) */}
          <div className="lg:col-span-7 space-y-6">
            
            {/* Sheet Linkage Card */}
            <div className="bg-[#0f1422] rounded-xl border border-gray-800 overflow-hidden shadow-xl" id="sheet_config_card">
              
              {/* Card Header */}
              <div className="bg-[#141b2d] px-5 py-4 border-b border-gray-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="text-[10px] uppercase tracking-wider font-semibold bg-emerald-500/15 text-emerald-400 px-2.5 py-0.5 rounded border border-emerald-500/20">
                    LINKED SHEET
                  </span>
                  <h2 className="font-bold text-gray-200 text-sm">การเลือกเอกสาร (LINKED SHEET)</h2>
                </div>
                <div className="flex items-center gap-1 text-xs text-gray-400 bg-emerald-500/5 px-2.5 py-1 rounded border border-emerald-500/10">
                  <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
                  <span>การผูกระบุตารางปลายทาง</span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 space-y-5">
                
                {/* Main instructions */}
                <p className="text-xs text-gray-400 leading-relaxed">
                  ระบุ URL สเปรดชีต ของท่านที่ต้องการใช้งานเพื่อให้ระบบเชื่อมโยงและซิงค์คัดกรองข้อมูลโครงสร้างได้ถูกต้อง
                </p>

                {/* Spreadsheet URL Row */}
                <div className="space-y-2">
                  <label className="text-xs text-gray-400 block font-semibold">
                    เบราว์เซอร์ URL สเปรดชีต Google Sheets ปลายทาง
                  </label>
                  <div className="flex gap-2.5">
                    <div className="relative w-full">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500">
                        <FileSpreadsheet className="w-4 h-4 text-emerald-400/80" />
                      </div>
                      <input 
                        type="text" 
                        placeholder="https://docs.google.com/spreadsheets/d/your-spreadsheet-id/edit"
                        value={spreadsheetUrl}
                        onChange={(e) => setSpreadsheetUrl(e.target.value)}
                        className="bg-[#121726] border border-gray-800 rounded-lg pl-9.5 pr-3.5 py-2.5 text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-gray-700 w-full"
                      />
                    </div>
                    <button 
                      onClick={() => syncSpreadsheet(token, spreadsheetUrl, selectedSheetName)}
                      disabled={isSyncing || !spreadsheetUrl || !token}
                      className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-800 disabled:text-gray-500 text-white font-bold px-4 py-2.5 rounded-lg text-xs transition duration-150 flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      ซิงค์ดึงข้อมูล
                    </button>
                  </div>
                </div>

                {/* If Spreadsheet details found */}
                {sheetDetails && (
                  <motion.div 
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-[#101726] border border-emerald-500/20 p-4 rounded-xl space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-400">พบไฟล์สเปรดชีต:</span>
                      <a 
                        href={spreadsheetUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-emerald-400 text-xs hover:underline flex items-center gap-1"
                      >
                        เปิดไฟล์สเปรดชีตจริง <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <h3 className="text-sm font-bold text-white font-mono break-all">
                      {sheetDetails.properties?.title || 'ไม่มีชื่อไฟล์'}
                    </h3>

                    {/* Sheet Selection Tab list */}
                    <div className="space-y-2">
                      <span className="text-xs text-gray-400 block font-semibold">เลือกแท็บชีตที่จะทำงาน:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {sheetDetails.sheets?.map((s: any) => {
                          const title = s.properties?.title;
                          const selected = selectedSheetName === title;
                          return (
                            <button
                              key={title}
                              onClick={() => {
                                setSelectedSheetName(title);
                                localStorage.setItem('noinashop_selected_sheet', title);
                                syncSpreadsheet(token, spreadsheetUrl, title);
                              }}
                              className={`text-[11px] px-3 py-1 rounded-full font-mono transition duration-150 cursor-pointer border ${
                                selected 
                                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 font-bold' 
                                  : 'bg-[#141b2d] text-gray-400 border-transparent hover:border-gray-800 hover:text-gray-200'
                              }`}
                            >
                              📁 {title}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* If Sync Error */}
                {syncError && (
                  <div className="bg-rose-500/10 border border-rose-500/20 px-3.5 py-3 rounded-lg text-rose-400 text-xs flex gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold block mb-0.5">ล้มเหลวในการเชื่อมต่อ:</span>
                      <p className="text-rose-300/90 leading-relaxed font-mono text-[11px]">
                        {syncError}
                      </p>
                    </div>
                  </div>
                )}

                {/* Auto Create Sheet Button (RECOMENDED) */}
                <div className="pt-2">
                  <button 
                    onClick={handleCreateNewSheet}
                    disabled={isCreatingSheet || !token}
                    className="w-full flex items-center justify-center gap-2 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 py-3 rounded-xl text-xs font-bold transition duration-150 cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                  >
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    สร้างสเปรดชีตใหม่บนไดรฟ์ของฉันโดยอัตโนมัติ (แนะนำ ✨ ทำงานได้ 100%)
                  </button>
                </div>

                {/* Help Guide Accordion */}
                <div className="bg-[#101424] p-4 rounded-lg border border-gray-800 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-gray-300 font-semibold">
                    <HelpCircle className="w-4 h-4 text-emerald-400" />
                    <span>คู่มือการสตรีมตารางอย่างง่ายได้ผล:</span>
                  </div>
                  <ul className="space-y-1.5 text-gray-400 list-disc list-inside">
                    <li>เปิดชีตขึ้นมาผ่าน <span className="text-gray-300">Google Sheets</span> เพื่อใช้เก็บข้อมูล</li>
                    <li>ตั้งชื่อชีตและคัดลอกเบราว์เซอร์ URL มาผูกเพื่อเชื่อมต่อ หรือคลิกปุ่มสีเขียว "สร้างสเปรดชีตใหม่โดยอัตโนมัติ" ด้านบนได้เลยครับ!</li>
                  </ul>
                </div>

                {/* Error Card shown as in screenshot: ไม่สามารถสร้างสเปรดชีตใหม่ได้ */}
                <AnimatePresence>
                  {showErrorCard && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="bg-rose-950/20 border border-rose-500/40 p-4 rounded-xl space-y-3"
                    >
                      <div className="flex items-center gap-2.5 text-rose-400 font-bold text-xs">
                        <AlertTriangle className="w-4 h-4 text-rose-400" />
                        <span>ไม่สามารถสร้างสเปรดชีตใหม่ได้</span>
                      </div>
                      <p className="text-rose-300 text-xs leading-normal">
                        เกิดข้อผิดพลาด: {errorCardMsg}
                      </p>
                      
                      <button
                        onClick={handleCreateNewSheet}
                        disabled={isCreatingSheet}
                        className="w-full flex items-center justify-center gap-1.5 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 py-2 rounded-lg text-xs font-semibold transition duration-150 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isCreatingSheet ? 'animate-spin' : ''}`} />
                        สร้างสเปรดชีตใหม่บนไดรฟ์ของฉันทันที (แก้ไขปัญหา 404/สิทธิ์การเข้าถึง ✨)
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Clear Cache / Clear Data button */}
                <div className="flex justify-end pt-2 border-t border-gray-800">
                  <button 
                    onClick={handleClearCache}
                    className="flex items-center gap-1.5 text-gray-500 hover:text-rose-400 text-xs transition duration-150 cursor-pointer py-1 px-2 rounded hover:bg-rose-500/5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    ล้างข้อมูลสินค้า (ลบแคช)
                  </button>
                </div>

              </div>
            </div>

          </div>

        </div>

        {/* SECTION 3: SYNC PREVIEW & LIVE TESTING SIMULATOR */}
        {spreadsheetId && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-8 bg-[#0f1422] rounded-xl border border-gray-800 overflow-hidden shadow-2xl"
            id="sync_preview_panel"
          >
            {/* Header */}
            <div className="bg-[#141b2d] px-5 py-4 border-b border-gray-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-emerald-500/10 text-emerald-400 rounded-lg border border-emerald-500/20">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-200 text-sm">การเชื่อมโยงระบบแบบเรียลไทม์ (Live Data Sync)</h3>
                  <p className="text-[11px] text-gray-400">ตรวจสอบข้อมูลล่าสุดใน Google Sheet และจำลองการส่งข้อมูลเสมือนโดเมนจริง</p>
                </div>
              </div>

              {/* Simulation Dispatch Trigger */}
              <button
                onClick={handleSimulateOrder}
                disabled={isAddingOrder || !token}
                className="bg-amber-500 hover:bg-amber-400 disabled:bg-gray-800 disabled:text-gray-600 text-gray-950 font-bold px-4 py-2.5 rounded-xl text-xs transition duration-150 flex items-center gap-2 cursor-pointer shadow-lg hover:shadow-amber-500/20"
              >
                <Send className={`w-3.5 h-3.5 ${isAddingOrder ? 'animate-bounce' : ''}`} />
                จำลองการส่งข้อมูลคำสั่งซื้อใหม่เข้าระบบ (Sync Test Order ✨)
              </button>
            </div>

            {/* Sheet Rows Preview */}
            <div className="p-5">
              {sheetRows.length > 0 ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span>ข้อมูลคำสั่งซื้อที่พบในชีต ({sheetRows.length - 1} คำสั่งซื้อ)</span>
                    <span className="text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> ซิงค์กับ Google Drive สำเร็จแล้ว
                    </span>
                  </div>

                  {/* Responsive Table wrapper */}
                  <div className="overflow-x-auto rounded-lg border border-gray-800">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#121828] text-gray-400 text-[11px] uppercase tracking-wider font-bold">
                          {sheetRows[0]?.map((col: string, idx: number) => (
                            <th key={idx} className="p-3 border-b border-gray-800">{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800 text-[11px] font-mono">
                        {sheetRows.slice(1).reverse().map((row: any[], rowIdx: number) => (
                          <tr key={rowIdx} className="hover:bg-gray-800/40 text-gray-300">
                            {row.map((cell: any, cellIdx: number) => (
                              <td key={cellIdx} className="p-3 whitespace-nowrap">{cell?.toString()}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500 flex flex-col items-center justify-center gap-2">
                  <FileSpreadsheet className="w-8 h-8 text-gray-600 animate-pulse" />
                  <p className="text-xs">ไม่พบรายการข้อมูลคำสั่งซื้อในชีตนี้ หรือกำลังโหลดข้อมูล...</p>
                  <p className="text-[10px] text-gray-600">คุณสามารถลองคลิก "จำลองการส่งข้อมูลคำสั่งซื้อใหม่" เพื่อเพิ่มแถวหัวคอลัมน์และคำสั่งซื้อแรกได้ทันที!</p>
                </div>
              )}
            </div>

          </motion.div>
        )}

      </div>
    </div>
  );
}

