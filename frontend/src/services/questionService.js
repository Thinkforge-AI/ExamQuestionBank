/**
 * Question Service - Supabase RPC Only
 * No Django fallback - uses RPC functions exclusively
 */
import { supabase } from '@/lib/supabase'
import { QuestionModel } from '@/models/Question'
import { groupByPaper } from '@/lib/questionPapers'

const toQuestionModel = (raw) => {
  if (!raw || typeof raw !== 'object') return null
  return QuestionModel.fromRpcWithExtras(raw)
}

const mapQuestionList = (list) => {
  if (!Array.isArray(list)) return []
  return list
    .map(item => toQuestionModel(item))
    .filter(Boolean)
}

// 標籤可以是陣列，也可以是逗號分隔的字串
const toIdList = (tags) => {
  const ids = (Array.isArray(tags) ? tags : String(tags || '').split(',')).map(Number).filter(Boolean)
  return ids.length ? ids : null
}

// 資料庫一次最多回 1000 列，分批讀完。build 每次要回傳一個排好順序的新查詢
const readAll = async (build) => {
  const PAGE = 1000
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

const chunk = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

const questionService = {
  // Get questions with filters
  async getQuestions(params = {}) {
    const { data, error } = await supabase.rpc('get_questions', {
      p_subject: params.subject || null,
      p_difficulty: params.difficulty || null,
      p_type: params.type || params.question_type || null,
      p_year: params.year ? parseInt(params.year) : null,
      p_keyword: params.keyword || null,
      p_category: params.category || null,
      p_tag_ids: toIdList(params.tags),
      p_tag_mode: params.tag_mode || 'or',
      p_page: params.page || 1,
      p_page_size: params.page_size || 20
    })
    if (error) throw new Error(error.message)
    if (data?.results) {
      return { data: { ...data, results: mapQuestionList(data.results) } }
    }
    if (Array.isArray(data)) {
      return { data: mapQuestionList(data) }
    }
    return { data }
  },

  // 某種題型的所有題目，依歷屆考卷分組。只有篩選用的欄位，題目內容用 getContents 另外拿
  async getPapers(type) {
    const [questions, exams, links] = await Promise.all([
      readAll(() => supabase.from('question').select('id, type, subject, category, year, difficulty, source').eq('type', type).order('id')),
      type === 'essay' ? [] : readAll(() => supabase.from('exam').select('id, name').eq('publish', true).order('id')),
      type === 'essay' ? [] : readAll(() => supabase.from('exam_question')
        .select('exam_id, question_id, order, exam!inner(publish)').eq('exam.publish', true).order('id'))
    ])
    return groupByPaper(questions, exams, links)
  },

  async getContents(ids) {
    const parts = await Promise.all(chunk(ids, 100).map(async (part) => {
      const { data, error } = await supabase.from('question')
        .select('id, content, explanation, type, difficulty, subject, category, year, source, options:question_option(id, content, is_correct, order)')
        .in('id', part)
      if (error) throw new Error(error.message)
      return data
    }))
    return parts.flat().map((question) => ({ ...question, options: [...question.options].sort((a, b) => a.order - b.order) }))
  },

  // 內容有關鍵字、又有指定標籤的題目 id
  async findIds({ type, keyword, tagIds = [], tagMode = 'or' }) {
    const [byKeyword, byTag] = await Promise.all([
      keyword && readAll(() => supabase.from('question').select('id').eq('type', type)
        .ilike('content', `%${keyword.replace(/[\\%_]/g, '\\$&')}%`).order('id')),
      tagIds.length && readAll(() => supabase.from('question_tag').select('question_id, tag_id').in('tag_id', tagIds)
        .order('question_id').order('tag_id'))
    ])
    const counts = new Map()
    for (const { question_id: id } of byTag || []) counts.set(id, (counts.get(id) || 0) + 1)
    const tagged = new Set([...counts].filter(([, count]) => tagMode !== 'and' || count === tagIds.length).map(([id]) => id))
    if (!byKeyword) return tagged
    return new Set(byKeyword.map(({ id }) => id).filter((id) => !byTag || tagged.has(id)))
  },

  // Get single question detail
  async getQuestion(id) {
    const { data, error } = await supabase.rpc('get_question_detail', {
      p_id: parseInt(id)
    })
    if (error) throw new Error(error.message)
    return { data: data ? toQuestionModel(data) : null }
  },

  // Toggle bookmark for a question
  async bookmarkQuestion(questionId) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('請先登入')

    // Check if already bookmarked
    const { data: existing } = await supabase.from('bookmark')
      .select('id')
      .match({ user_id: user.id, question_id: questionId })
      .maybeSingle()

    if (existing) {
      // Remove bookmark
      await supabase.from('bookmark').delete().eq('id', existing.id)
      return { data: { bookmarked: false } }
    } else {
      // Add bookmark
      await supabase.from('bookmark').insert({ user_id: user.id, question_id: questionId })
      return { data: { bookmarked: true } }
    }
  },

  // Get user's bookmarked questions
  async getBookmarkedQuestions() {
    const { data, error } = await supabase.rpc('get_bookmarks')
    if (error) throw new Error(error.message)
    return { data: mapQuestionList(data || []) }
  },

  // Update a question (admin only)
  async updateQuestion(questionId, questionData) {
    const updatePayload = QuestionModel.toUpdatePayload(questionId, questionData)
    const { data, error } = await supabase.rpc('update_question', updatePayload)
    if (error) throw new Error(error.message)
    return { data }
  },

  // Create a new question (admin only)
  async createQuestion(questionData) {
    const payload = QuestionModel.toAddPayload(questionData)
    const { data, error } = await supabase.rpc('add_question', payload)
    if (error) throw new Error(error.message)
    return { data: { id: data } }
  },

  // Delete a question (admin only)
  async deleteQuestion(questionId) {
    const { data, error } = await supabase.rpc('delete_question', {
      p_id: Number(questionId)
    })
    if (error) throw new Error(error.message)
    return { data }
  },

  // Get question options
  async getQuestionOptions(questionId) {
    const res = await this.getQuestion(questionId)
    return { data: res.data?.options || [] }
  },

  // Bulk create questions (admin only)
  async bulkCreateQuestions(questions) {
    const results = []
    for (let i = 0; i < questions.length; i += 1) {
      try {
        const payload = QuestionModel.toAddPayload(questions[i])
        const { data, error } = await supabase.rpc('add_question', payload)
        if (error) throw error
        results.push({ success: true, id: data, index: i })
      } catch (error) {
        results.push({ success: false, errors: error.message || error, index: i })
      }
    }
    return { data: results }
  },

  // Get next question (random from pool)
  async getNextQuestion(params = {}) {
    const result = await this.getQuestions({ ...params, page_size: 1 })
    const questions = result.data?.results || []
    return { data: questions[0] || null }
  },

  // Submit attempt (currently just returns success - can be enhanced later)
  async submitAttempt(questionId, attemptData) {
    // For now, we don't track individual attempts in Supabase
    // This can be added later with a question_attempt table
    return { data: { success: true, question_id: questionId } }
  },

  // Get attempts (placeholder - needs table)
  async getAttempts() {
    return { data: [] }
  },

  // Bulk update questions (admin only)
  async bulkUpdateQuestions(updates = []) {
    if (!Array.isArray(updates) || updates.length === 0) {
      return { data: { results: [] } }
    }

    const results = []

    for (let i = 0; i < updates.length; i += 1) {
      const update = updates[i]
      try {
        if (!update || update.id === undefined || update.id === null) {
          throw new Error('id is required')
        }

        const existing = await this.getQuestion(update.id)
        if (!existing?.data) {
          throw new Error('question not found')
        }

        const merged = { ...existing.data }
        Object.keys(update).forEach((key) => {
          if (update[key] !== undefined) {
            merged[key] = update[key]
          }
        })

        await this.updateQuestion(update.id, merged)
        results.push({ success: true, id: update.id, index: i })
      } catch (error) {
        results.push({ success: false, id: update?.id, index: i, errors: error?.message || error })
      }
    }

    return { data: { results } }
  }
}

export default questionService
