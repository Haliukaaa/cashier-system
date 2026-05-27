'use client'
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { getRemainingStock } from '../lib/db'

export function useRealTimeStock(dayId) {
  const [stock, setStock] = useState({})
  const [loading, setLoading] = useState(true)

  const fetchStock = useCallback(async () => {
    if (!dayId) return
    try {
      const remaining = await getRemainingStock(dayId)
      setStock(remaining)
    } catch (e) {
      console.error('Stock fetch error:', e)
    } finally {
      setLoading(false)
    }
  }, [dayId])

  useEffect(() => {
    fetchStock()
  }, [fetchStock])

  useEffect(() => {
    if (!dayId) return

    // Subscribe to new transaction_items
    const channel = supabase
      .channel(`stock-day-${dayId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'transaction_items'
      }, () => {
        fetchStock()
      })
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'daily_stock'
      }, () => {
        fetchStock()
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'daily_stock'
      }, () => {
        fetchStock()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [dayId, fetchStock])

  return { stock, loading, refetch: fetchStock }
}
