import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'
import type { PreferencePatch, UserPreferences } from '../types/api'
import { getErrorMessage } from '../utils/chat'

export function usePreferences(userId: string | null) {
  const [preferenceRecord, setPreferenceRecord] = useState<{
    userId: string
    value: UserPreferences
  } | null>(null)
  const [requestState, setRequestState] = useState<{
    userId: string
    loading: boolean
    error: string | null
  } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [reloadId, setReloadId] = useState(0)
  const preferences =
    preferenceRecord?.userId === userId ? preferenceRecord.value : null
  const loading = Boolean(
    userId && (requestState?.userId !== userId || requestState.loading),
  )
  const error =
    actionError ??
    (requestState?.userId === userId ? requestState.error : null)

  useEffect(() => {
    if (!userId) {
      return
    }

    let active = true
    void api
      .getPreferences(userId)
      .then((loadedPreferences) => {
        if (active) {
          setPreferenceRecord({ userId, value: loadedPreferences })
          setRequestState({ userId, loading: false, error: null })
          setActionError(null)
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setRequestState({
            userId,
            loading: false,
            error: getErrorMessage(loadError),
          })
        }
      })

    return () => {
      active = false
    }
  }, [userId, reloadId])

  const load = useCallback(() => {
    if (!userId) {
      return
    }

    setRequestState({ userId, loading: true, error: null })
    setActionError(null)
    setNotice(null)
    setReloadId((current) => current + 1)
  }, [userId])

  const update = useCallback(
    async (patch: PreferencePatch): Promise<boolean> => {
      if (!userId) {
        return false
      }

      setSaving(true)
      setActionError(null)
      setNotice(null)

      try {
        const updatedPreferences = await api.updatePreferences(userId, patch)
        setPreferenceRecord({ userId, value: updatedPreferences })
        setRequestState({ userId, loading: false, error: null })
        setNotice('Your preferences have been saved.')
        return true
      } catch (updateError) {
        setActionError(getErrorMessage(updateError))
        return false
      } finally {
        setSaving(false)
      }
    },
    [userId],
  )

  const reset = useCallback(async (): Promise<boolean> => {
    if (!userId) {
      return false
    }

    setSaving(true)
    setActionError(null)
    setNotice(null)

    try {
      const resetPreferences = await api.resetPreferences(userId)
      setPreferenceRecord({ userId, value: resetPreferences })
      setRequestState({ userId, loading: false, error: null })
      setNotice('Adaptation has been reset to the original settings.')
      return true
    } catch (resetError) {
      setActionError(getErrorMessage(resetError))
      return false
    } finally {
      setSaving(false)
    }
  }, [userId])

  return {
    error,
    load,
    loading,
    notice,
    preferences,
    reset,
    saving,
    update,
  }
}
