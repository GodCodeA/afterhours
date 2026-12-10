import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api'
import type { NewsResponse } from '../types/api'
import { getErrorMessage } from '../utils/chat'

export function useNews() {
  const [response, setResponse] = useState<NewsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const responseRef = useRef<NewsResponse | null>(null)
  const requestRef = useRef<Promise<void> | null>(null)

  const refresh = useCallback(() => {
    if (requestRef.current) {
      return requestRef.current
    }

    const isInitialLoad = responseRef.current === null
    if (isInitialLoad) {
      setLoading(true)
    } else {
      setRefreshing(true)
    }
    setError(null)

    const request = (async () => {
      try {
        const news = await api.getNews()
        responseRef.current = news
        setResponse(news)
      } catch (reason) {
        setError(getErrorMessage(reason))
      } finally {
        setLoading(false)
        setRefreshing(false)
        requestRef.current = null
      }
    })()

    requestRef.current = request
    return request
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return { error, loading, refresh, refreshing, response }
}
