import { reactive } from 'vue'
import { rpc } from './supabase'

/** 全部標籤，包含還沒有題目的。只有管理畫面需要；一般頁面用 bank.tags 就好 */
export const tags = reactive({ list: [], loaded: false, error: null })

const PAGE = 100

export async function loadTags() {
  try {
    const list = []
    for (;;) {
      const { results, count } = await rpc('get_tags', { p_limit: PAGE, p_offset: list.length })
      list.push(...results)
      if (!results.length || list.length >= count) break
    }
    tags.list = list
    tags.loaded = true
    tags.error = null
  } catch (error) {
    tags.error = error
  }
}

export const createTag = (name) => rpc('create_tag', { p_name: name })
export const renameTag = (id, name) => rpc('update_tag', { p_id: id, p_name: name })
export const deleteTag = (id) => rpc('delete_tag', { p_id: id })
export const tagQuestions = (questionIds, add, remove = []) =>
  rpc('tag_questions', { p_question_ids: questionIds, p_add: add, p_remove: remove })
