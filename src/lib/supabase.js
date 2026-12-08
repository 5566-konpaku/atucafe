import { createClient } from '@supabase/supabase-js';

// Vite はビルド時に import.meta.env.VITE_* を埋め込みます。
// 環境変数を変更した場合は再デプロイ（再ビルド）が必要です。
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

// 設定ミスを早期に検出するためのチェック結果（UI でのエラー表示に使用）
export const supabaseConfigError = (() => {
  if (!supabaseUrl || !supabaseAnonKey) {
    return 'Supabase の接続設定（VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY）が見つかりません。';
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(supabaseUrl)) {
    return 'VITE_SUPABASE_URL の形式が正しくありません（例: https://xxxx.supabase.co）。';
  }
  // anon キー（JWT）に含まれるプロジェクト ID と URL のプロジェクト ID が一致するか確認
  try {
    const payload = JSON.parse(atob(supabaseAnonKey.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const urlRef = new URL(supabaseUrl).hostname.split('.')[0];
    if (payload?.ref && payload.ref !== urlRef) {
      return 'VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY が別の Supabase プロジェクトを指しています。';
    }
  } catch {
    // 新形式のキー（sb_publishable_...）は JWT ではないためスキップ
  }
  return '';
})();

if (supabaseConfigError) {
  console.error(`[supabase] ${supabaseConfigError}`);
}

export const supabase = createClient(
  supabaseUrl || 'https://invalid.supabase.co',
  supabaseAnonKey || 'missing-anon-key'
);

// fetch 自体が失敗した場合（DNS 解決失敗・URL 誤り・ネットワーク断）のメッセージを分かりやすく変換
export const describeSupabaseError = (error) => {
  const message = error?.message || String(error || '');
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return supabaseConfigError
      ? `サーバーに接続できません: ${supabaseConfigError}`
      : 'サーバーに接続できませんでした。通信環境を確認して、もう一度お試しください。';
  }
  return message;
};
