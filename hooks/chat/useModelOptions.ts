import { useCallback, useMemo } from 'react';
import useSWR from 'swr';
import { fetcher, sendJson } from '../../lib/fetcher';
import { PROVIDER_KEY_SETTING, configuredModelName, isModelListProvider } from '../../lib/aiProvider';
import type { AIProvider } from '../../types/models';

type SettingsMap = Record<string, string>;

export interface UseModelOptionsReturn {
  /** The model chats currently use; empty until settings load or when it can't be known. */
  currentModel: string;
  /** The current model plus any others the provider offers; empty whenever `currentModel` is. */
  modelOptions: string[];
  /** Saves the model site-wide, as changing it on the Settings page would. Rejects if the save fails. */
  saveModel: (model: string) => Promise<void>;
}

/**
 * The saved model and the provider's alternatives, for the chat page's model pickers. Uses the
 * same SWR keys as the Settings page, so a change made in either place shows up in the other.
 */
export function useModelOptions(): UseModelOptionsReturn {
  const { data, mutate: mutateSettings } = useSWR<SettingsMap>('/api/settings', fetcher);
  // The shared fetcher hands back error bodies (e.g. an expired login) as data.
  const settings = data && !('error' in data) ? data : undefined;
  const provider = (settings?.aiProvider as AIProvider | undefined) || 'deepseek';
  const hasKey = !!(settings?.[PROVIDER_KEY_SETTING[provider]] || settings?.apiKey);

  const { data: modelList } = useSWR<{ models?: string[] }>(
    settings && hasKey && isModelListProvider(provider) ? `/api/settings/models?provider=${provider}` : null,
    fetcher,
    // Every fetch is a call out to the provider, so load the catalogue once per visit.
    { revalidateIfStale: false, revalidateOnFocus: false, revalidateOnReconnect: false },
  );

  const currentModel = settings ? configuredModelName(provider, settings.modelName) : '';
  const listed = modelList?.models;
  const modelOptions = useMemo(() => {
    if (!currentModel) return [];
    const models = Array.isArray(listed) ? listed : [];
    // A custom name typed in on the Settings page isn't in the provider's list.
    return models.includes(currentModel) ? models : [currentModel, ...models];
  }, [currentModel, listed]);

  const saveModel = useCallback(async (model: string) => {
    await mutateSettings(async current => {
      await sendJson('/api/settings', 'POST', { modelName: model });
      return { ...current, modelName: model };
    }, {
      optimisticData: current => ({ ...current, modelName: model }),
      rollbackOnError: true,
    });
  }, [mutateSettings]);

  return { currentModel, modelOptions, saveModel };
}
