import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
if (!url || !key) throw new Error('缺少 VITE_SUPABASE_URL 或 VITE_SUPABASE_ANON_KEY')

export const supabase = createClient(url, key)

/** 取出 Supabase 回應的 data;有錯就丟出來 */
export function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export const rpc = async (name, args) => unwrap(await supabase.rpc(name, args))
