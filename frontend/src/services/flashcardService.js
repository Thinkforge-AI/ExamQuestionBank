/**
 * Flashcard Service - Supabase RPC Only
 * No Django fallback - uses RPC functions exclusively
 */
import { supabase } from '@/lib/supabase'

const normalizeFlashcardStatus = (status) => {
    if (status === 'review') return 'reviewing'
    return status || 'learning'
}

const normalizeFlashcard = (item = {}) => {
    const question = item.question || {}

    return {
        ...item,
        status: normalizeFlashcardStatus(item.status),
        interval: item.interval ?? item.interval_days ?? 1,
        interval_days: item.interval_days ?? item.interval ?? 1,
        question: typeof question === 'object' ? question.id ?? item.question_id ?? null : question ?? item.question_id ?? null,
        question_id: item.question_id ?? (typeof question === 'object' ? question.id ?? null : question ?? null),
        question_content: item.question_content ?? question.content ?? '',
        question_subject: item.question_subject ?? question.subject ?? question.subject_name ?? '',
        question_explanation: item.question_explanation ?? question.explanation ?? '',
        question_options: item.question_options ?? question.options ?? []
    }
}

const flashcardService = {
    // Get all flashcards for current user
    async getFlashcards() {
        const { data, error } = await supabase.rpc('get_flashcards')
        if (error) throw new Error(error.message)
        return (data || []).map(normalizeFlashcard)
    },

    // 快閃卡頁要用的：卡片連同題目、選項和解析，依下次複習的日期排
    async getCards() {
        const PAGE = 1000 // 資料庫一次最多回這麼多
        const cards = []
        for (let from = 0; ; from += PAGE) {
            const { data, error } = await supabase.from('flashcard')
                .select('id, status, ease_factor, interval_days, repetition, next_review_date, review_count, question!inner(id, type, content, explanation, subject, category, year, options:question_option(id, content, is_correct, order))')
                .order('next_review_date').order('id').range(from, from + PAGE - 1)
            if (error) throw new Error(error.message)
            cards.push(...data)
            if (data.length < PAGE) break
        }
        return cards.map((card) => ({
            ...card,
            question: { ...card.question, options: [...card.question.options].sort((a, b) => a.order - b.order) }
        }))
    },

    // Create flashcard from question
    async createFlashcard(payload) {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) throw new Error('請先登入後再使用快閃卡功能')

        const questionId = payload?.question_id ?? payload?.question
        if (questionId === undefined || questionId === null) {
            throw new Error('question_id is required')
        }

        const { data, error } = await supabase.from('flashcard').insert({
            user_id: user.id,
            question_id: questionId,
            status: 'learning',
            ease_factor: 2.5,
            interval_days: 1,
            repetition: 0,
            review_count: 0,
            next_review_date: new Date().toISOString().split('T')[0]
        }).select().single()

        if (error) throw new Error(error.message)
        return data
    },

    // 記錄這次複習，評分見 lib/flashcards.js
    async reviewFlashcard(flashcardId, rating) {
        const { data, error } = await supabase.rpc('review_flashcard', {
            p_flashcard_id: flashcardId,
            p_rating: rating
        })
        if (error) throw new Error(error.message)
        return data
    },

    // 改下次複習的日期，其他進度不動
    async reschedule(ids, date) {
        for (let i = 0; i < ids.length; i += 100) {
            const { error } = await supabase.from('flashcard').update({ next_review_date: date }).in('id', ids.slice(i, i + 100))
            if (error) throw new Error(error.message)
        }
    },

    async deleteFlashcards(ids) {
        for (let i = 0; i < ids.length; i += 100) {
            const { error } = await supabase.from('flashcard').delete().in('id', ids.slice(i, i + 100))
            if (error) throw new Error(error.message)
        }
    },

    // Delete flashcard
    async deleteFlashcard(flashcardId) {
        const { error } = await supabase.from('flashcard').delete().eq('id', flashcardId)
        if (error) throw new Error(error.message)
        return { success: true }
    }
}

export default flashcardService
