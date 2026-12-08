import React, { useState, useEffect, useMemo } from 'react';
import { supabase, describeSupabaseError } from './lib/supabase';
import {
  Coffee,
  GraduationCap,
  MapPin,
  Calendar,
  Clock,
  CheckCircle2,
  MessageSquare,
  Store,
  ShieldCheck,
  Sparkles,
  Tag,
  Send,
  CreditCard,
  Smartphone,
  LogOut,
  PlusCircle,
  Users,
  Ticket,
  Flame,
  Lock,
  AlertCircle,
  Check
} from 'lucide-react';

// エリア・店舗プリセット（熊本中心・拡張可能）
const AREA_OPTIONS = [
  '中央区・黒髪/子飼',
  '中央区・下通/水前寺',
  '東区・帯山/健軍',
  '北区・武蔵ヶ丘/光の森',
  '宇城・松橋/三角周辺'
];

const GENERAL_SHOPS_BY_AREA = {
  '中央区・黒髪/子飼': ['スターバックス 熊本黒髪店', 'マクドナルド 熊本黒髪店', 'コメダ珈琲店 熊本子飼店', 'ガスト 熊本黒髪店'],
  '中央区・下通/水前寺': ['スターバックス 熊本下通店', 'コメダ珈琲店 熊本水前寺店', 'マクドナルド 熊本下通店', 'ジョイフル 熊本水前寺店'],
  '東区・帯山/健軍': ['コメダ珈琲店 熊本帯山店', 'スターバックス 熊本健軍店', 'マクドナルド 熊本帯山店', 'ガスト 熊本健軍店'],
  '北区・武蔵ヶ丘/光の森': ['スターバックス ゆめタウン光の森店', 'コメダ珈琲店 熊本武蔵ヶ丘店', 'マクドナルド 熊本光の森店', 'ジョイフル 熊本武蔵ヶ丘店'],
  '宇城・松橋/三角周辺': ['スターバックス イオンモール宇城店', 'マクドナルド 3号松橋店', 'ジョイフル 宇城松橋店']
};

const SUBJECT_OPTIONS = ['英語', '数学', '国語', '理科', '社会', '定期テスト対策', '受験対策'];
const ADMIN_PIN = '0606'; // 運営管理画面ロック用PIN（必要に応じて変更してください）

// クーポンコード生成
const generateCouponCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'STC-';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
};

export default function App() {
  // 認証・ユーザー状態
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [tutorDetail, setTutorDetail] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // ログイン／新規登録フォーム
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedRole, setSelectedRole] = useState('student'); // 'student' | 'tutor' | 'cafe'
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');

  // ナビゲーション・運営PIN
  const [activeTab, setActiveTab] = useState('search');
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // マスターデータ（Supabaseから取得）
  const [tutors, setTutors] = useState([]);
  const [cafes, setCafes] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [timeSales, setTimeSales] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [messagesByBooking, setMessagesByBooking] = useState({});

  // 受講生：検索・予約フォーム
  const [searchArea, setSearchArea] = useState(AREA_OPTIONS[0]);
  const [placeType, setPlaceType] = useState('partner'); // 'partner' | 'general' | 'custom'
  const [selectedCafeId, setSelectedCafeId] = useState('');
  const [generalShop, setGeneralShop] = useState(GENERAL_SHOPS_BY_AREA[AREA_OPTIONS[0]][0]);
  const [customPlace, setCustomPlace] = useState('');
  const [selectedCouponId, setSelectedCouponId] = useState('');
  const [bookingDate, setBookingDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().split('T')[0];
  });
  const [timeSlot, setTimeSlot] = useState('16:00 - 18:00');
  const [subject, setSubject] = useState('数学');
  const [hours, setHours] = useState(2);
  const [paymentMethod, setPaymentMethod] = useState('card'); // 'card' | 'paypay'
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // PayPay手動送金モーダル・チャット入力
  const [paypayModalBooking, setPaypayModalBooking] = useState(null);
  const [chatInputs, setChatInputs] = useState({});

  // 家庭教師：プロフィール・稼働設定フォーム
  const [tutorForm, setTutorForm] = useState({
    university: '',
    faculty: '',
    hourly_rate: 2500,
    transport: '自転車',
    available_slots: '平日 16:00〜21:00 / 土日 10:00〜19:00',
    areas: [AREA_OPTIONS[0]],
    subjects: ['数学', '英語'],
    bio: ''
  });

  // 提携カフェ：店舗情報・クーポン発行・タイムセール配信フォーム
  const [myCafeForm, setMyCafeForm] = useState({
    name: '',
    area: AREA_OPTIONS[0],
    address: '',
    is_accepting_now: true,
    available_seats: 4,
    available_hours: '10:00 - 20:00'
  });
  const [couponForm, setCouponForm] = useState({
    title: '',
    category: 'ドリンク特典',
    max_count: 30
  });
  const [saleForm, setSaleForm] = useState({
    time_slot: '今から2時間',
    offer_text: '学習席利用でドリンク100円OFF',
    remaining_seats: 3
  });

  // 決済戻りURLの検知
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentResult = params.get('payment');
    const bookingId = params.get('booking_id');
    if (paymentResult === 'success' && bookingId) {
      supabase
        .from('bookings')
        .update({ payment_status: 'paid' })
        .eq('id', bookingId)
        .then(() => {
          alert('クレジットカード／決済が完了しました！講師の承認をお待ちください。');
          fetchAllData();
          window.history.replaceState({}, '', window.location.pathname);
        });
    } else if (paymentResult === 'cancel') {
      alert('決済がキャンセルされました。予約一覧から再度決済手続きを行えます。');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // セッション監視と初期データ取得
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      if (currentSession?.user) {
        loadUserProfile(currentSession.user.id);
      } else {
        setAuthLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        loadUserProfile(nextSession.user.id);
      } else {
        setProfile(null);
        setTutorDetail(null);
        setAuthLoading(false);
      }
    });

    fetchAllData();

    // Realtime購読
    const channel = supabase
      .channel('stacafe-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => fetchAllData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cafe_coupons' }, () => fetchAllData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cafe_time_sales' }, () => fetchAllData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cafes' }, () => fetchAllData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, () => fetchMessages())
      .subscribe();

    return () => {
      subscription.unsubscribe();
      supabase.removeChannel(channel);
    };
  }, []);

  // ユーザープロフィール読み込み
  const loadUserProfile = async (userId) => {
    setAuthLoading(true);
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (prof) {
      setProfile(prof);
      if (prof.role === 'tutor') {
        const { data: tDetail } = await supabase.from('tutor_details').select('*').eq('user_id', userId).single();
        if (tDetail) {
          setTutorDetail(tDetail);
          setTutorForm({
            university: tDetail.university || '',
            faculty: tDetail.faculty || '',
            hourly_rate: tDetail.hourly_rate || 2500,
            transport: tDetail.transport || '自転車',
            available_slots: tDetail.available_slots || '',
            areas: tDetail.areas?.length ? tDetail.areas : [AREA_OPTIONS[0]],
            subjects: tDetail.subjects?.length ? tDetail.subjects : ['数学'],
            bio: tDetail.bio || ''
          });
        }
      }
      if (prof.role === 'cafe') {
        const { data: ownedCafes } = await supabase.from('cafes').select('*').eq('owner_id', userId);
        if (ownedCafes && ownedCafes.length > 0) {
          const c = ownedCafes[0];
          setMyCafeForm({
            name: c.name,
            area: c.area,
            address: c.address || '',
            is_accepting_now: c.is_accepting_now,
            available_seats: c.available_seats,
            available_hours: c.available_hours
          });
        }
      }
    }
    setAuthLoading(false);
  };

  // 全マスター＆予約データ取得
  const fetchAllData = async () => {
    const [{ data: profs }, { data: tDetails }, { data: cafeList }, { data: couponList }, { data: saleList }, { data: bookingList }] =
      await Promise.all([
        supabase.from('profiles').select('*'),
        supabase.from('tutor_details').select('*'),
        supabase.from('cafes').select('*').order('created_at', { ascending: false }),
        supabase.from('cafe_coupons').select('*').order('created_at', { ascending: false }),
        supabase.from('cafe_time_sales').select('*').order('created_at', { ascending: false }),
        supabase.from('bookings').select('*').order('created_at', { ascending: false })
      ]);

    const mergedTutors = (tDetails || []).map((td) => {
      const p = (profs || []).find((pr) => pr.id === td.user_id);
      return {
        ...td,
        full_name: p?.full_name || '講師',
        is_verified: p?.is_verified || false
      };
    });

    setTutors(mergedTutors);
    setCafes(cafeList || []);
    setCoupons(couponList || []);
    setTimeSales(saleList || []);
    setBookings(bookingList || []);
    fetchMessages();
  };

  const fetchMessages = async () => {
    const { data: msgs } = await supabase.from('chat_messages').select('*').order('created_at', { ascending: true });
    const grouped = {};
    (msgs || []).forEach((m) => {
      if (!grouped[m.booking_id]) grouped[m.booking_id] = [];
      grouped[m.booking_id].push(m);
    });
    setMessagesByBooking(grouped);
  };

  // エリア変更時の店舗プリセット連動
  useEffect(() => {
    const partnerInArea = cafes.filter((c) => c.area === searchArea && c.is_accepting_now);
    if (partnerInArea.length > 0) {
      setSelectedCafeId(partnerInArea[0].id);
    } else {
      setSelectedCafeId('');
    }
    const generalList = GENERAL_SHOPS_BY_AREA[searchArea] || [];
    if (generalList.length > 0) {
      setGeneralShop(generalList[0]);
    }
  }, [searchArea, cafes]);

  // 選択中カフェに紐づく有効クーポン
  const availableCouponsForSelectedCafe = useMemo(() => {
    if (placeType !== 'partner' || !selectedCafeId) return [];
    return coupons.filter((c) => c.cafe_id === selectedCafeId && c.is_active && c.used_count < c.max_count);
  }, [placeType, selectedCafeId, coupons]);

  useEffect(() => {
    if (availableCouponsForSelectedCafe.length > 0) {
      setSelectedCouponId(availableCouponsForSelectedCafe[0].id);
    } else {
      setSelectedCouponId('');
    }
  }, [availableCouponsForSelectedCafe]);

  // エリア＆科目で絞り込んだ講師一覧
  const matchedTutors = useMemo(() => {
    return tutors.filter((t) => {
      const areaMatch = Array.isArray(t.areas) && t.areas.includes(searchArea);
      const subjectMatch = !subject || (Array.isArray(t.subjects) && t.subjects.includes(subject));
      return areaMatch && subjectMatch;
    });
  }, [tutors, searchArea, subject]);

  // 新規登録処理
  const handleSignUp = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthMessage('');

    const { data, error } = await supabase.auth.signUp({
      email,
      password
    });

    if (error) {
      setAuthError(describeSupabaseError(error));
      return;
    }

    if (data?.user) {
      const userId = data.user.id;
      const { error: profErr } = await supabase.from('profiles').insert({
        id: userId,
        role: selectedRole,
        full_name: fullName || email.split('@')[0],
        email,
        phone,
        is_verified: selectedRole === 'student'
      });

      if (profErr) {
        setAuthError('プロフィール保存エラー: ' + describeSupabaseError(profErr));
        return;
      }

      if (selectedRole === 'tutor') {
        await supabase.from('tutor_details').insert({
          user_id: userId,
          university: '熊本大学',
          hourly_rate: 2500,
          areas: [AREA_OPTIONS[0]],
          subjects: ['数学', '英語'],
          transport: '自転車',
          available_slots: '平日夕方・土日'
        });
      } else if (selectedRole === 'cafe') {
        await supabase.from('cafes').insert({
          owner_id: userId,
          name: `${fullName || '提携'}カフェ`,
          area: AREA_OPTIONS[0],
          is_partner: true,
          is_accepting_now: true,
          available_seats: 4,
          available_hours: '10:00 - 20:00'
        });
      }

      setAuthMessage('登録が完了しました！');
      await loadUserProfile(userId);
      await fetchAllData();
    }
  };

  // ログイン処理
  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthMessage('');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(describeSupabaseError(error));
      return;
    }
    if (data?.user) {
      await loadUserProfile(data.user.id);
      await fetchAllData();
    }
  };

  // ログアウト
  const handleLogout = async () => {
    await supabase.auth.signOut();
    setAdminUnlocked(false);
    setActiveTab('search');
  };

  // 受講生：マッチング申請＆決済処理
  const handleCreateBooking = async (tutor) => {
    if (!session?.user) return alert('ログインしてください');
    setSubmittingBooking(true);

    try {
      const chosenCafeId = placeType === 'partner' ? selectedCafeId || null : null;
      const chosenCustomPlace =
        placeType === 'partner'
          ? null
          : placeType === 'general'
          ? generalShop
          : customPlace || '指定カフェ';

      const totalAmount = (tutor.hourly_rate || 2500) * Number(hours);
      const couponCode = placeType === 'partner' && selectedCouponId ? generateCouponCode() : null;
      const initialPaymentStatus = paymentMethod === 'paypay' ? 'pending_paypay' : 'unpaid';

      const { data: created, error } = await supabase
        .from('bookings')
        .insert({
          student_id: session.user.id,
          tutor_id: tutor.user_id,
          cafe_id: chosenCafeId,
          custom_place_name: chosenCustomPlace,
          area: searchArea,
          coupon_id: placeType === 'partner' && selectedCouponId ? selectedCouponId : null,
          booking_date: bookingDate,
          time_slot: timeSlot,
          subject,
          hours: Number(hours),
          total_amount: totalAmount,
          payment_method: paymentMethod,
          payment_status: initialPaymentStatus,
          status: 'pending',
          coupon_code: couponCode,
          is_coupon_redeemed: false
        })
        .select()
        .single();

      if (error) throw error;

      await fetchAllData();
      setActiveTab('bookings');

      if (paymentMethod === 'card') {
        // Netlify FunctionでStripe Checkoutセッション作成
        const res = await fetch('/.netlify/functions/create-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookingId: created.id,
            title: `スタカフェ指導（${subject} ${hours}時間 / ${tutor.full_name}講師）`,
            amount: totalAmount,
            paymentMethod: 'card',
            customerEmail: session.user.email
          })
        });
        const data = await res.json();
        if (data?.url) {
          window.location.href = data.url;
        } else {
          alert('マッチング申請を送信しました。（Stripe環境変数未設定の場合は予約一覧から決済状態を確認できます）');
        }
      } else {
        // PayPay選択時はPayPay決済案内モーダルを表示
        setPaypayModalBooking(created);
      }
    } catch (err) {
      alert('申請エラー: ' + err.message);
    } finally {
      setSubmittingBooking(false);
    }
  };

  // PayPay決済完了報告（受講生側）
  const handleConfirmPaypaySent = async (bookingId) => {
    await supabase.from('bookings').update({ payment_status: 'paid' }).eq('id', bookingId);
    setPaypayModalBooking(null);
    await fetchAllData();
    alert('PayPay決済完了として記録しました！');
  };

  // 講師：マッチング承認・辞退
  const handleUpdateBookingStatus = async (bookingId, nextStatus) => {
    await supabase.from('bookings').update({ status: nextStatus }).eq('id', bookingId);
    await fetchAllData();
  };

  // 提携カフェ：クーポン消込（来店確認）
  const handleRedeemCoupon = async (booking) => {
    await supabase.from('bookings').update({ is_coupon_redeemed: true }).eq('id', booking.id);
    if (booking.coupon_id) {
      const targetCoupon = coupons.find((c) => c.id === booking.coupon_id);
      if (targetCoupon) {
        await supabase
          .from('cafe_coupons')
          .update({ used_count: (targetCoupon.used_count || 0) + 1 })
          .eq('id', targetCoupon.id);
      }
    }
    await fetchAllData();
    alert('来店確認とクーポン消込を完了しました！');
  };

  // 講師プロフィール保存
  const handleSaveTutorProfile = async (e) => {
    e.preventDefault();
    if (!session?.user) return;
    await supabase.from('tutor_details').upsert({
      user_id: session.user.id,
      ...tutorForm,
      hourly_rate: Number(tutorForm.hourly_rate),
      updated_at: new Date().toISOString()
    });
    await fetchAllData();
    alert('講師プロフィール・対応エリアを保存しました！');
  };

  // 提携カフェ店舗設定保存
  const handleSaveCafeSettings = async (e) => {
    e.preventDefault();
    if (!session?.user) return;
    const existing = cafes.find((c) => c.owner_id === session.user.id);
    if (existing) {
      await supabase.from('cafes').update(myCafeForm).eq('id', existing.id);
    } else {
      await supabase.from('cafes').insert({
        owner_id: session.user.id,
        ...myCafeForm,
        is_partner: true
      });
    }
    await fetchAllData();
    alert('店舗の受け入れ設定を保存しました！');
  };

  // 提携カフェ：新規クーポン発行
  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    const myCafe = cafes.find((c) => c.owner_id === session?.user?.id);
    if (!myCafe) return alert('先に店舗情報を保存してください');
    if (!couponForm.title.trim()) return alert('クーポン特典名を入力してください');

    await supabase.from('cafe_coupons').insert({
      cafe_id: myCafe.id,
      title: couponForm.title.trim(),
      category: couponForm.category,
      max_count: Number(couponForm.max_count) || 30,
      used_count: 0,
      is_active: true
    });
    setCouponForm({ title: '', category: 'ドリンク特典', max_count: 30 });
    await fetchAllData();
    alert('新しいクーポンを発行しました！受講生画面に即時反映されます。');
  };

  // クーポン公開／停止切替
  const handleToggleCoupon = async (coupon) => {
    await supabase.from('cafe_coupons').update({ is_active: !coupon.is_active }).eq('id', coupon.id);
    await fetchAllData();
  };

  // 提携カフェ：タイムセール配信
  const handlePublishTimeSale = async (e) => {
    e.preventDefault();
    const myCafe = cafes.find((c) => c.owner_id === session?.user?.id);
    if (!myCafe) return alert('先に店舗情報を保存してください');

    await supabase.from('cafe_time_sales').insert({
      cafe_id: myCafe.id,
      time_slot: saleForm.time_slot,
      offer_text: saleForm.offer_text,
      remaining_seats: Number(saleForm.remaining_seats) || 2,
      is_active: true
    });
    await fetchAllData();
    alert('空き席タイムセール通知を配信しました！');
  };

  // タイムセールワンタップ適用（受講生）
  const handleApplyTimeSale = (sale) => {
    const targetCafe = cafes.find((c) => c.id === sale.cafe_id);
    if (targetCafe) {
      setSearchArea(targetCafe.area);
      setPlaceType('partner');
      setSelectedCafeId(targetCafe.id);
      setActiveTab('search');
    }
  };

  // チャット送信
  const handleSendMessage = async (bookingId) => {
    const text = (chatInputs[bookingId] || '').trim();
    if (!text || !session?.user) return;

    await supabase.from('chat_messages').insert({
      booking_id: bookingId,
      sender_id: session.user.id,
      sender_name: profile?.full_name || 'ユーザー',
      message: text
    });

    setChatInputs((prev) => ({ ...prev, [bookingId]: '' }));
    await fetchMessages();
  };

  // ヘルパー名取得
  const getTutorName = (id) => tutors.find((t) => t.user_id === id)?.full_name || '家庭教師';
  const getCafeName = (booking) => {
    if (booking.cafe_id) {
      return cafes.find((c) => c.id === booking.cafe_id)?.name || '提携カフェ';
    }
    return booking.custom_place_name || '指定カフェ';
  };
  const getCouponTitle = (couponId) => coupons.find((c) => c.id === couponId)?.title || null;

  // ローディング表示
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F9F9F9] flex items-center justify-center text-[#1E3932]">
        <div className="text-center space-y-2">
          <Coffee className="w-10 h-10 mx-auto text-[#006241] animate-pulse" />
          <p className="font-semibold">スタカフェを読み込み中...</p>
        </div>
      </div>
    );
  }

  // 未ログイン時：ログイン・新規登録画面
  if (!session) {
    return (
      <div className="min-h-screen bg-[#F2F0EB] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-[#D4E9E2] overflow-hidden">
          <div className="bg-[#1E3932] text-white p-6 text-center">
            <div className="inline-flex items-center gap-2 bg-[#006241] px-4 py-1.5 rounded-full text-xs font-semibold tracking-wider mb-3">
              <Coffee className="w-4 h-4 text-[#CBA258]" />
              STUDYCAFE MATCH
            </div>
            <h1 className="text-2xl font-bold tracking-tight">スタカフェ</h1>
            <p className="text-xs text-[#D4E9E2] mt-1">
              お気に入りのカフェ・ファミレスで学ぶ家庭教師マッチング
            </p>
          </div>

          <div className="p-6">
            <div className="flex rounded-full bg-[#F2F0EB] p-1 mb-5">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthError(''); }}
                className={`flex-1 py-2 rounded-full text-sm font-bold transition ${
                  authMode === 'login' ? 'bg-[#006241] text-white shadow' : 'text-[#1E3932]'
                }`}
              >
                ログイン
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('signup'); setAuthError(''); }}
                className={`flex-1 py-2 rounded-full text-sm font-bold transition ${
                  authMode === 'signup' ? 'bg-[#006241] text-white shadow' : 'text-[#1E3932]'
                }`}
              >
                新規登録
              </button>
            </div>

            {authError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}
            {authMessage && (
              <div className="mb-4 p-3 rounded-xl bg-[#D4E9E2] text-[#1E3932] text-xs font-semibold">
                {authMessage}
              </div>
            )}

            <form onSubmit={authMode === 'login' ? handleLogin : handleSignUp} className="space-y-4">
              {authMode === 'signup' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#1E3932] mb-1.5">ご利用区分を選択</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'student', label: '受講生・保護者' },
                        { id: 'tutor', label: '家庭教師（講師）' },
                        { id: 'cafe', label: '提携カフェ店舗' }
                      ].map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSelectedRole(r.id)}
                          className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                            selectedRole === r.id
                              ? 'bg-[#D4E9E2] border-[#006241] text-[#1E3932]'
                              : 'bg-white border-gray-200 text-gray-600'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1E3932] mb-1">お名前（または店舗名）</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="例：山田 太郎 / カフェ黒髪"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:border-[#006241]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1E3932] mb-1">電話番号</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="090-0000-0000"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:border-[#006241]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-[#1E3932] mb-1">メールアドレス</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@email.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:border-[#006241]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E3932] mb-1">パスワード（6文字以上）</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:border-[#006241]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[#006241] hover:bg-[#1E3932] text-white font-bold text-sm transition shadow-md"
              >
                {authMode === 'login' ? 'スタカフェにログイン' : 'アカウントを新規作成'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const roleLabelMap = {
    student: '受講生・保護者',
    tutor: '家庭教師（講師）',
    cafe: '提携カフェ店舗',
    admin: '運営管理'
  };

  return (
    <div className="min-h-screen bg-[#F9F9F9] text-[#1E3932] pb-16">
      {/* ヘッダー */}
      <header className="bg-[#1E3932] text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#006241] flex items-center justify-center border border-[#CBA258]">
              <Coffee className="w-5 h-5 text-[#CBA258]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-wide">スタカフェ</span>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#D4E9E2] text-[#1E3932] font-bold">
                  {roleLabelMap[profile?.role] || 'メンバー'}
                </span>
              </div>
              <p className="text-xs text-[#D4E9E2]">{profile?.full_name} さん</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#006241] hover:bg-[#00704A] text-xs font-semibold transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            ログアウト
          </button>
        </div>

        {/* ナビゲーションタブ */}
        <div className="bg-[#006241] border-t border-white/10">
          <div className="max-w-5xl mx-auto px-4 flex items-center gap-1 overflow-x-auto">
            {profile?.role === 'student' && (
              <>
                <button
                  onClick={() => setActiveTab('search')}
                  className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition ${
                    activeTab === 'search' ? 'border-[#CBA258] text-white' : 'border-transparent text-[#D4E9E2]'
                  }`}
                >
                  カフェ・講師を探す
                </button>
                <button
                  onClick={() => setActiveTab('bookings')}
                  className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition ${
                    activeTab === 'bookings' ? 'border-[#CBA258] text-white' : 'border-transparent text-[#D4E9E2]'
                  }`}
                >
                  予約・クーポン・チャット ({bookings.filter((b) => b.student_id === session.user.id).length})
                </button>
              </>
            )}

            {profile?.role === 'tutor' && (
              <>
                <button
                  onClick={() => setActiveTab('tutor_requests')}
                  className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition ${
                    activeTab === 'tutor_requests' ? 'border-[#CBA258] text-white' : 'border-transparent text-[#D4E9E2]'
                  }`}
                >
                  マッチング依頼・チャット ({bookings.filter((b) => b.tutor_id === session.user.id).length})
                </button>
                <button
                  onClick={() => setActiveTab('tutor_profile')}
                  className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition ${
                    activeTab === 'tutor_profile' ? 'border-[#CBA258] text-white' : 'border-transparent text-[#D4E9E2]'
                  }`}
                >
                  スケジュール・行ける範囲
                </button>
              </>
            )}

            {profile?.role === 'cafe' && (
              <>
                <button
                  onClick={() => setActiveTab('cafe_manage')}
                  className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition ${
                    activeTab === 'cafe_manage' ? 'border-[#CBA258] text-white' : 'border-transparent text-[#D4E9E2]'
                  }`}
                >
                  クーポン発行・タイムセール・来店消込
                </button>
                <button
                  onClick={() => setActiveTab('cafe_shop')}
                  className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition ${
                    activeTab === 'cafe_shop' ? 'border-[#CBA258] text-white' : 'border-transparent text-[#D4E9E2]'
                  }`}
                >
                  店舗受け入れ設定
                </button>
              </>
            )}

            <button
              onClick={() => setActiveTab('admin')}
              className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition ml-auto ${
                activeTab === 'admin' ? 'border-[#CBA258] text-white' : 'border-transparent text-[#D4E9E2]'
              }`}
            >
              運営管理
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {/* 緊急空席・タイムセールバナー（受講生向け） */}
        {profile?.role === 'student' && activeTab === 'search' && timeSales.filter((s) => s.is_active).length > 0 && (
          <div className="space-y-2">
            {timeSales
              .filter((s) => s.is_active)
              .slice(0, 2)
              .map((sale) => {
                const cafe = cafes.find((c) => c.id === sale.cafe_id);
                return (
                  <div
                    key={sale.id}
                    className="bg-[#1E3932] text-white rounded-2xl p-4 border-l-4 border-[#CBA258] flex flex-wrap items-center justify-between gap-3 shadow"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-[#CBA258]/20 flex items-center justify-center text-[#CBA258]">
                        <Flame className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#CBA258]">
                          提携カフェ空き席オファー（{cafe?.name || '提携店'}・{sale.time_slot}）
                        </p>
                        <p className="text-sm font-bold">
                          {sale.offer_text} <span className="text-xs font-normal text-[#D4E9E2]">（残り{sale.remaining_seats}席）</span>
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleApplyTimeSale(sale)}
                      className="px-4 py-2 rounded-full bg-[#CBA258] hover:bg-[#b58d43] text-[#1E3932] font-bold text-xs transition"
                    >
                      この店舗で選ぶ
                    </button>
                  </div>
                );
              })}
          </div>
        )}

        {/* ==================== 受講生：検索・予約画面 ==================== */}
        {profile?.role === 'student' && activeTab === 'search' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* 左：場所・日時・決済条件 */}
            <div className="lg:col-span-5 bg-white rounded-3xl p-5 border border-[#D4E9E2] shadow-sm space-y-4 h-fit">
              <h2 className="text-base font-bold text-[#1E3932] flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#006241]" />
                1. 場所・日時・お支払い方法を指定
              </h2>

              <div>
                <label className="block text-xs font-bold mb-1">エリア</label>
                <select
                  value={searchArea}
                  onChange={(e) => setSearchArea(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-[#F9F9F9]"
                >
                  {AREA_OPTIONS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5">お店のタイプ</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'partner', label: '★提携カフェ' },
                    { id: 'general', label: 'スタバ/コメダ等' },
                    { id: 'custom', label: '店舗名を入力' }
                  ].map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => setPlaceType(pt.id)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                        placeType === pt.id
                          ? 'bg-[#006241] text-white border-[#006241]'
                          : 'bg-[#F9F9F9] text-[#1E3932] border-gray-200'
                      }`}
                    >
                      {pt.label}
                    </button>
                  ))}
                </div>
              </div>

              {placeType === 'partner' && (
                <>
                  <div>
                    <label className="block text-xs font-bold mb-1">提携カフェを選択</label>
                    <select
                      value={selectedCafeId}
                      onChange={(e) => setSelectedCafeId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#006241] bg-[#D4E9E2]/40 text-sm font-semibold"
                    >
                      {cafes.filter((c) => c.area === searchArea).length === 0 ? (
                        <option value="">このエリアの提携店は準備中です</option>
                      ) : (
                        cafes
                          .filter((c) => c.area === searchArea)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              ★ {c.name}（空席{c.available_seats}席・{c.is_accepting_now ? '受入可' : '混雑中'}）
                            </option>
                          ))
                      )}
                    </select>
                  </div>

                  {availableCouponsForSelectedCafe.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold mb-1 text-[#006241] flex items-center gap-1">
                        <Ticket className="w-3.5 h-3.5" />
                        店舗クーポンを選択
                      </label>
                      <select
                        value={selectedCouponId}
                        onChange={(e) => setSelectedCouponId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBA258] bg-[#F2F0EB] text-sm font-bold"
                      >
                        <option value="">クーポンを使わない</option>
                        {availableCouponsForSelectedCafe.map((cp) => (
                          <option key={cp.id} value={cp.id}>
                            {cp.title}（残り{cp.max_count - cp.used_count}枚）
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}

              {placeType === 'general' && (
                <div>
                  <label className="block text-xs font-bold mb-1">カフェ・ファミレスを選択</label>
                  <select
                    value={generalShop}
                    onChange={(e) => setGeneralShop(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-[#F9F9F9]"
                  >
                    {(GENERAL_SHOPS_BY_AREA[searchArea] || []).map((shop) => (
                      <option key={shop} value={shop}>{shop}</option>
                    ))}
                  </select>
                </div>
              )}

              {placeType === 'custom' && (
                <div>
                  <label className="block text-xs font-bold mb-1">ご希望の店舗名・住所</label>
                  <input
                    type="text"
                    value={customPlace}
                    onChange={(e) => setCustomPlace(e.target.value)}
                    placeholder="例：コメダ珈琲店〇〇店、マクドナルド〇〇店"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">希望日</label>
                  <input
                    type="date"
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">時間帯</label>
                  <select
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                  >
                    <option value="10:00 - 12:00">10:00 - 12:00</option>
                    <option value="13:00 - 15:00">13:00 - 15:00</option>
                    <option value="16:00 - 18:00">16:00 - 18:00</option>
                    <option value="18:30 - 20:30">18:30 - 20:30</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">指導科目</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                  >
                    {SUBJECT_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">指導時間</label>
                  <select
                    value={hours}
                    onChange={(e) => setHours(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                  >
                    <option value={1}>1時間</option>
                    <option value={2}>2時間</option>
                    <option value={3}>3時間</option>
                  </select>
                </div>
              </div>

              {/* 決済方法選択：カード or PayPay */}
              <div>
                <label className="block text-xs font-bold mb-1.5">お支払い方法</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`p-3 rounded-2xl border text-left transition flex items-center gap-2 ${
                      paymentMethod === 'card'
                        ? 'bg-[#D4E9E2] border-[#006241] text-[#1E3932] font-bold'
                        : 'bg-white border-gray-200 text-gray-600'
                    }`}
                  >
                    <CreditCard className="w-4 h-4 text-[#006241] shrink-0" />
                    <div>
                      <p className="text-xs font-bold">カード決済</p>
                      <p className="text-[10px] opacity-80">VISA / Master / JCB</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paypay')}
                    className={`p-3 rounded-2xl border text-left transition flex items-center gap-2 ${
                      paymentMethod === 'paypay'
                        ? 'bg-[#D4E9E2] border-[#006241] text-[#1E3932] font-bold'
                        : 'bg-white border-gray-200 text-gray-600'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-[#006241] shrink-0" />
                    <div>
                      <p className="text-xs font-bold">PayPay決済</p>
                      <p className="text-[10px] opacity-80">PayPayアプリでお支払い</p>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* 右：条件に合う家庭教師一覧 */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#1E3932] flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-[#006241]" />
                  2. 行ける範囲が一致する講師（{matchedTutors.length}名）
                </h2>
                <span className="text-xs text-gray-500">{searchArea} / {subject}</span>
              </div>

              {matchedTutors.length === 0 ? (
                <div className="bg-white rounded-3xl p-8 text-center border border-gray-200">
                  <p className="text-sm font-bold text-gray-600">
                    現在「{searchArea}」で「{subject}」に対応できる登録講師が見つかりません。
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    エリアや科目を変更するか、家庭教師アカウントで対応エリアを追加してテストしてみてください。
                  </p>
                </div>
              ) : (
                matchedTutors.map((t) => {
                  const total = (t.hourly_rate || 2500) * Number(hours);
                  return (
                    <div
                      key={t.user_id}
                      className="bg-white rounded-3xl p-5 border border-[#D4E9E2] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-base text-[#1E3932]">{t.full_name}</span>
                          <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#F2F0EB] text-[#1E3932] font-semibold">
                            {t.university} {t.faculty}
                          </span>
                          <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#D4E9E2] text-[#006241] font-bold">
                            移動：{t.transport}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600">
                          対応科目：{(t.subjects || []).join('・')} ／ 対応エリア：{(t.areas || []).join('、')}
                        </p>
                        <p className="text-xs text-gray-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#006241]" />
                          稼働目安：{t.available_slots}
                        </p>
                        {t.bio && <p className="text-xs text-[#1E3932] bg-[#F9F9F9] p-2.5 rounded-xl mt-1">{t.bio}</p>}
                      </div>

                      <div className="sm:text-right shrink-0 space-y-2 border-t sm:border-t-0 pt-3 sm:pt-0">
                        <div>
                          <span className="text-xs text-gray-500">時給 ¥{(t.hourly_rate || 2500).toLocaleString()}</span>
                          <p className="text-lg font-extrabold text-[#006241]">合計 ¥{total.toLocaleString()}</p>
                        </div>
                        <button
                          disabled={submittingBooking}
                          onClick={() => handleCreateBooking(t)}
                          className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#006241] hover:bg-[#1E3932] text-white text-xs font-bold transition shadow"
                        >
                          {paymentMethod === 'card' ? 'カード決済へ進む' : 'PayPayで申し込む'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ==================== 受講生：予約・クーポン・チャット ==================== */}
        {profile?.role === 'student' && activeTab === 'bookings' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#1E3932]">予約一覧・デジタルクーポン・合流チャット</h2>
            {bookings.filter((b) => b.student_id === session.user.id).length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center text-sm text-gray-500">
                まだ予約はありません。
              </div>
            ) : (
              bookings
                .filter((b) => b.student_id === session.user.id)
                .map((b) => {
                  const couponTitle = getCouponTitle(b.coupon_id);
                  const msgs = messagesByBooking[b.id] || [];
                  return (
                    <div key={b.id} className="bg-white rounded-3xl p-5 border border-[#D4E9E2] shadow-sm space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-base">{getCafeName(b)}</span>
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#F2F0EB] font-semibold">
                              講師：{getTutorName(b.tutor_id)}
                            </span>
                            <span
                              className={`text-xs px-3 py-0.5 rounded-full font-bold ${
                                b.status === 'approved'
                                  ? 'bg-[#D4E9E2] text-[#006241]'
                                  : b.status === 'cancelled'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {b.status === 'approved' ? 'マッチング成立' : b.status === 'cancelled' ? '辞退・キャンセル' : '承認待ち'}
                            </span>
                          </div>
                          <p className="text-xs text-gray-600 mt-1">
                            {b.booking_date}（{b.time_slot}）／ {b.subject}（{b.hours}時間）／ ¥{Number(b.total_amount).toLocaleString()}
                            （{b.payment_method === 'card' ? 'カード' : 'PayPay'}・
                            {b.payment_status === 'paid' ? '決済済み' : '決済確認中/未完了'}）
                          </p>
                        </div>

                        {b.payment_method === 'paypay' && b.payment_status !== 'paid' && (
                          <button
                            onClick={() => setPaypayModalBooking(b)}
                            className="px-4 py-2 rounded-full bg-[#006241] text-white text-xs font-bold"
                          >
                            PayPay決済を表示
                          </button>
                        )}
                      </div>

                      {/* クーポン提示カード */}
                      {couponTitle && (
                        <div className="bg-[#1E3932] text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] text-[#CBA258] font-bold">提携カフェ・デジタルクーポン</p>
                            <p className="text-sm font-bold">{couponTitle}</p>
                            <p className="text-xs text-[#D4E9E2] mt-0.5">
                              消込コード：<span className="font-mono font-bold text-white">{b.coupon_code}</span>
                            </p>
                          </div>
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold ${
                              b.is_coupon_redeemed ? 'bg-gray-600 text-gray-200' : 'bg-[#CBA258] text-[#1E3932]'
                            }`}
                          >
                            {b.is_coupon_redeemed ? '来店確認・利用済み' : '店舗で提示してください'}
                          </span>
                        </div>
                      )}

                      {/* 合流チャット */}
                      <div className="bg-[#F9F9F9] rounded-2xl p-3.5 space-y-2.5">
                        <p className="text-xs font-bold text-[#1E3932] flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-[#006241]" />
                          座席・合流チャット
                        </p>
                        <div className="max-h-40 overflow-y-auto space-y-1.5">
                          {msgs.length === 0 ? (
                            <p className="text-xs text-gray-400">まだメッセージはありません。座席位置などを連絡しましょう。</p>
                          ) : (
                            msgs.map((m) => (
                              <div key={m.id} className="text-xs bg-white p-2 rounded-xl border border-gray-100">
                                <span className="font-bold text-[#006241]">{m.sender_name}：</span>
                                <span>{m.message}</span>
                              </div>
                            ))
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={chatInputs[b.id] || ''}
                            onChange={(e) => setChatInputs((prev) => ({ ...prev, [b.id]: e.target.value }))}
                            placeholder="例：窓側の2人席に座っています！"
                            className="flex-1 px-3 py-2 rounded-full border border-gray-300 text-xs bg-white"
                          />
                          <button
                            onClick={() => handleSendMessage(b.id)}
                            className="px-4 py-2 rounded-full bg-[#006241] text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Send className="w-3.5 h-3.5" />
                            送信
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        )}

        {/* ==================== 家庭教師：依頼承認・チャット ==================== */}
        {profile?.role === 'tutor' && activeTab === 'tutor_requests' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#1E3932]">届いているマッチング依頼</h2>
            {bookings.filter((b) => b.tutor_id === session.user.id).length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center text-sm text-gray-500">
                まだマッチング依頼はありません。プロフィールや対応エリアを設定して待機しましょう。
              </div>
            ) : (
              bookings
                .filter((b) => b.tutor_id === session.user.id)
                .map((b) => {
                  const msgs = messagesByBooking[b.id] || [];
                  return (
                    <div key={b.id} className="bg-white rounded-3xl p-5 border border-[#D4E9E2] shadow-sm space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-bold text-base">
                            {b.booking_date}（{b.time_slot}）＠ {getCafeName(b)}
                          </p>
                          <p className="text-xs text-gray-600 mt-0.5">
                            エリア：{b.area} ／ 科目：{b.subject}（{b.hours}時間）／ 報酬目安：¥{Number(b.total_amount).toLocaleString()}
                          </p>
                        </div>

                        {b.status === 'pending' ? (
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleUpdateBookingStatus(b.id, 'approved')}
                              className="px-4 py-2 rounded-full bg-[#006241] text-white text-xs font-bold"
                            >
                              承認する
                            </button>
                            <button
                              onClick={() => handleUpdateBookingStatus(b.id, 'cancelled')}
                              className="px-4 py-2 rounded-full bg-gray-200 text-gray-700 text-xs font-bold"
                            >
                              辞退する
                            </button>
                          </div>
                        ) : (
                          <span className="px-3 py-1 rounded-full bg-[#D4E9E2] text-[#006241] text-xs font-bold">
                            {b.status === 'approved' ? '承認済み（成立）' : 'キャンセル済み'}
                          </span>
                        )}
                      </div>

                      <div className="bg-[#F9F9F9] rounded-2xl p-3.5 space-y-2">
                        <div className="max-h-36 overflow-y-auto space-y-1.5">
                          {msgs.map((m) => (
                            <div key={m.id} className="text-xs bg-white p-2 rounded-xl border border-gray-100">
                              <span className="font-bold text-[#006241]">{m.sender_name}：</span>
                              <span>{m.message}</span>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={chatInputs[b.id] || ''}
                            onChange={(e) => setChatInputs((prev) => ({ ...prev, [b.id]: e.target.value }))}
                            placeholder="合流予定や到着連絡を送る"
                            className="flex-1 px-3 py-2 rounded-full border border-gray-300 text-xs bg-white"
                          />
                          <button
                            onClick={() => handleSendMessage(b.id)}
                            className="px-4 py-2 rounded-full bg-[#006241] text-white text-xs font-bold"
                          >
                            送信
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        )}

        {/* ==================== 家庭教師：スケジュール・行ける範囲 ==================== */}
        {profile?.role === 'tutor' && activeTab === 'tutor_profile' && (
          <form onSubmit={handleSaveTutorProfile} className="bg-white rounded-3xl p-6 border border-[#D4E9E2] shadow-sm space-y-4">
            <h2 className="text-base font-bold text-[#1E3932]">スケジュールと行ける範囲（対応エリア）の登録</h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">大学・所属</label>
                <input
                  type="text"
                  value={tutorForm.university}
                  onChange={(e) => setTutorForm({ ...tutorForm, university: e.target.value })}
                  placeholder="例：熊本大学"
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">学部・学年など</label>
                <input
                  type="text"
                  value={tutorForm.faculty}
                  onChange={(e) => setTutorForm({ ...tutorForm, faculty: e.target.value })}
                  placeholder="例：教育学部 3年"
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">希望時給（円）</label>
                <input
                  type="number"
                  value={tutorForm.hourly_rate}
                  onChange={(e) => setTutorForm({ ...tutorForm, hourly_rate: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">移動手段</label>
                <select
                  value={tutorForm.transport}
                  onChange={(e) => setTutorForm({ ...tutorForm, transport: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                >
                  <option value="自転車">自転車</option>
                  <option value="原付・バイク">原付・バイク</option>
                  <option value="自家用車">自家用車</option>
                  <option value="公共交通機関">公共交通機関</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">対応可能スケジュール（曜日・時間帯）</label>
                <input
                  type="text"
                  value={tutorForm.available_slots}
                  onChange={(e) => setTutorForm({ ...tutorForm, available_slots: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">行ける範囲（対応エリア・複数選択可）</label>
              <div className="flex flex-wrap gap-2">
                {AREA_OPTIONS.map((a) => {
                  const active = tutorForm.areas.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        const next = active ? tutorForm.areas.filter((x) => x !== a) : [...tutorForm.areas, a];
                        setTutorForm({ ...tutorForm, areas: next });
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                        active ? 'bg-[#006241] text-white border-[#006241]' : 'bg-[#F9F9F9] text-gray-700 border-gray-300'
                      }`}
                    >
                      {a}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">指導可能科目</label>
              <div className="flex flex-wrap gap-2">
                {SUBJECT_OPTIONS.map((s) => {
                  const active = tutorForm.subjects.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        const next = active ? tutorForm.subjects.filter((x) => x !== s) : [...tutorForm.subjects, s];
                        setTutorForm({ ...tutorForm, subjects: next });
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                        active ? 'bg-[#1E3932] text-white border-[#1E3932]' : 'bg-[#F9F9F9] text-gray-700 border-gray-300'
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">自己紹介・指導スタイル</label>
              <textarea
                rows={3}
                value={tutorForm.bio}
                onChange={(e) => setTutorForm({ ...tutorForm, bio: e.target.value })}
                placeholder="カフェでリラックスしながら苦手を一緒に克服しましょう！"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
              />
            </div>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-[#006241] hover:bg-[#1E3932] text-white text-sm font-bold transition"
            >
              スケジュール・対応範囲を保存する
            </button>
          </form>
        )}

        {/* ==================== 提携カフェ：クーポン発行・タイムセール・消込 ==================== */}
        {profile?.role === 'cafe' && activeTab === 'cafe_manage' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* クーポン新規発行 */}
            <form onSubmit={handleCreateCoupon} className="bg-white rounded-3xl p-5 border border-[#D4E9E2] shadow-sm space-y-3">
              <h2 className="text-base font-bold text-[#1E3932] flex items-center gap-2">
                <Ticket className="w-5 h-5 text-[#006241]" />
                店舗オリジナルクーポンの発行
              </h2>
              <div>
                <label className="block text-xs font-bold mb-1">特典内容</label>
                <input
                  type="text"
                  required
                  value={couponForm.title}
                  onChange={(e) => setCouponForm({ ...couponForm, title: e.target.value })}
                  placeholder="例：勉強利用でドリンク100円OFF"
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">種別</label>
                  <select
                    value={couponForm.category}
                    onChange={(e) => setCouponForm({ ...couponForm, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                  >
                    <option value="ドリンク特典">ドリンク特典</option>
                    <option value="フード・スイーツ">フード・スイーツ</option>
                    <option value="席優先・割引">席優先・割引</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">発行上限枚数</label>
                  <input
                    type="number"
                    min={1}
                    value={couponForm.max_count}
                    onChange={(e) => setCouponForm({ ...couponForm, max_count: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-[#006241] text-white text-xs font-bold"
              >
                クーポンを発行する
              </button>

              {/* 発行済みクーポン一覧 */}
              <div className="pt-2 space-y-2">
                <p className="text-xs font-bold text-gray-600">発行済みクーポン</p>
                {coupons
                  .filter((c) => cafes.some((cf) => cf.id === c.cafe_id && cf.owner_id === session.user.id))
                  .map((cp) => (
                    <div key={cp.id} className="flex items-center justify-between bg-[#F9F9F9] p-2.5 rounded-xl text-xs">
                      <div>
                        <p className="font-bold">{cp.title}</p>
                        <p className="text-gray-500">利用 {cp.used_count} / {cp.max_count} 枚</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleCoupon(cp)}
                        className={`px-3 py-1 rounded-full font-bold ${
                          cp.is_active ? 'bg-[#D4E9E2] text-[#006241]' : 'bg-gray-200 text-gray-600'
                        }`}
                      >
                        {cp.is_active ? '公開中' : '停止中'}
                      </button>
                    </div>
                  ))}
              </div>
            </form>

            {/* 緊急空席タイムセール配信 */}
            <form onSubmit={handlePublishTimeSale} className="bg-white rounded-3xl p-5 border border-[#D4E9E2] shadow-sm space-y-3 h-fit">
              <h2 className="text-base font-bold text-[#1E3932] flex items-center gap-2">
                <Flame className="w-5 h-5 text-[#CBA258]" />
                空き席・タイムセール即時配信
              </h2>
              <div>
                <label className="block text-xs font-bold mb-1">対象時間帯</label>
                <input
                  type="text"
                  value={saleForm.time_slot}
                  onChange={(e) => setSaleForm({ ...saleForm, time_slot: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">オファー内容</label>
                <input
                  type="text"
                  value={saleForm.offer_text}
                  onChange={(e) => setSaleForm({ ...saleForm, offer_text: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">空席数</label>
                <input
                  type="number"
                  min={1}
                  value={saleForm.remaining_seats}
                  onChange={(e) => setSaleForm({ ...saleForm, remaining_seats: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-[#1E3932] text-white text-xs font-bold"
              >
                空き席通知を配信する
              </button>
            </form>

            {/* 来店予定＆クーポン消込 */}
            <div className="md:col-span-2 bg-white rounded-3xl p-5 border border-[#D4E9E2] shadow-sm space-y-3">
              <h2 className="text-base font-bold text-[#1E3932]">来客予定・クーポン消込（来店確認）</h2>
              {bookings.filter((b) => cafes.some((cf) => cf.id === b.cafe_id && cf.owner_id === session.user.id)).length === 0 ? (
                <p className="text-xs text-gray-500">自店舗を指定した予約はまだありません。</p>
              ) : (
                bookings
                  .filter((b) => cafes.some((cf) => cf.id === b.cafe_id && cf.owner_id === session.user.id))
                  .map((b) => (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-[#F9F9F9]">
                      <div className="text-xs">
                        <p className="font-bold text-sm">
                          {b.booking_date}（{b.time_slot}）— 講師：{getTutorName(b.tutor_id)}
                        </p>
                        <p className="text-gray-600">
                          クーポン：{getCouponTitle(b.coupon_id) || 'なし'} ／ コード：{b.coupon_code || '-'}
                        </p>
                      </div>
                      {b.is_coupon_redeemed ? (
                        <span className="px-3 py-1 rounded-full bg-gray-200 text-gray-700 text-xs font-bold">
                          消込済み
                        </span>
                      ) : (
                        <button
                          onClick={() => handleRedeemCoupon(b)}
                          className="px-4 py-2 rounded-full bg-[#006241] text-white text-xs font-bold"
                        >
                          来店確認・クーポン消込
                        </button>
                      )}
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {/* ==================== 提携カフェ：店舗設定 ==================== */}
        {profile?.role === 'cafe' && activeTab === 'cafe_shop' && (
          <form onSubmit={handleSaveCafeSettings} className="bg-white rounded-3xl p-6 border border-[#D4E9E2] shadow-sm space-y-4">
            <h2 className="text-base font-bold text-[#1E3932]">提携カフェ・店舗受け入れ設定</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">店舗名</label>
                <input
                  type="text"
                  required
                  value={myCafeForm.name}
                  onChange={(e) => setMyCafeForm({ ...myCafeForm, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">エリア</label>
                <select
                  value={myCafeForm.area}
                  onChange={(e) => setMyCafeForm({ ...myCafeForm, area: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                >
                  {AREA_OPTIONS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">学習利用提供席数</label>
                <input
                  type="number"
                  min={0}
                  value={myCafeForm.available_seats}
                  onChange={(e) => setMyCafeForm({ ...myCafeForm, available_seats: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">受入可能時間帯</label>
                <input
                  type="text"
                  value={myCafeForm.available_hours}
                  onChange={(e) => setMyCafeForm({ ...myCafeForm, available_hours: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 cursor-pointer py-2">
                  <input
                    type="checkbox"
                    checked={myCafeForm.is_accepting_now}
                    onChange={(e) => setMyCafeForm({ ...myCafeForm, is_accepting_now: e.target.checked })}
                    className="w-4 h-4 accent-[#006241]"
                  />
                  <span className="text-xs font-bold">現在、学習利用を受け入れ中</span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-[#006241] text-white text-sm font-bold"
            >
              店舗設定を保存する
            </button>
          </form>
        )}

        {/* ==================== 運営管理画面（PINロック） ==================== */}
        {activeTab === 'admin' && (
          <div className="bg-white rounded-3xl p-6 border border-[#D4E9E2] shadow-sm space-y-4">
            {!adminUnlocked ? (
              <div className="max-w-sm mx-auto py-6 text-center space-y-3">
                <Lock className="w-8 h-8 mx-auto text-[#006241]" />
                <h2 className="text-base font-bold">運営管理画面 PIN認証</h2>
                <input
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="PINコードを入力"
                  className="w-full px-4 py-2 rounded-xl border border-gray-300 text-center text-sm"
                />
                {pinError && <p className="text-xs text-red-600">{pinError}</p>}
                <button
                  onClick={() => {
                    if (pinInput === ADMIN_PIN) {
                      setAdminUnlocked(true);
                      setPinError('');
                    } else {
                      setPinError('PINコードが正しくありません');
                    }
                  }}
                  className="w-full py-2.5 rounded-full bg-[#1E3932] text-white text-xs font-bold"
                >
                  ロック解除
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#1E3932] flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#006241]" />
                    スタカフェ 運営管理ダッシュボード
                  </h2>
                  <button
                    onClick={() => setAdminUnlocked(false)}
                    className="text-xs underline text-gray-500"
                  >
                    ロックする
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-[#F2F0EB] p-4 rounded-2xl">
                    <p className="text-xs text-gray-600">登録講師数</p>
                    <p className="text-2xl font-extrabold text-[#1E3932]">{tutors.length}</p>
                  </div>
                  <div className="bg-[#F2F0EB] p-4 rounded-2xl">
                    <p className="text-xs text-gray-600">提携カフェ数</p>
                    <p className="text-2xl font-extrabold text-[#1E3932]">{cafes.length}</p>
                  </div>
                  <div className="bg-[#F2F0EB] p-4 rounded-2xl">
                    <p className="text-xs text-gray-600">予約件数</p>
                    <p className="text-2xl font-extrabold text-[#006241]">{bookings.length}</p>
                  </div>
                  <div className="bg-[#F2F0EB] p-4 rounded-2xl">
                    <p className="text-xs text-gray-600">クーポン消込数</p>
                    <p className="text-2xl font-extrabold text-[#006241]">
                      {bookings.filter((b) => b.is_coupon_redeemed).length}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* PayPay決済案内モーダル */}
      {paypayModalBooking && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#1E3932] flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-[#006241]" />
              PayPayでお支払い（¥{Number(paypayModalBooking.total_amount).toLocaleString()}）
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              PayPayアプリから指定の送金先またはQRコードへ <strong>¥{Number(paypayModalBooking.total_amount).toLocaleString()}</strong> をお送りいただいたあと、「送金完了を報告する」を押してください。
            </p>
            <div className="bg-[#F2F0EB] p-4 rounded-2xl text-center space-y-1">
              <p className="text-xs font-bold text-[#1E3932]">対象予約：{getCafeName(paypayModalBooking)}</p>
              <p className="text-xs text-gray-600">{paypayModalBooking.booking_date}（{paypayModalBooking.time_slot}）</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPaypayModalBooking(null)}
                className="flex-1 py-2.5 rounded-full bg-gray-200 text-gray-700 text-xs font-bold"
              >
                あとで払う
              </button>
              <button
                onClick={() => handleConfirmPaypaySent(paypayModalBooking.id)}
                className="flex-1 py-2.5 rounded-full bg-[#006241] text-white text-xs font-bold"
              >
                送金完了を報告する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
