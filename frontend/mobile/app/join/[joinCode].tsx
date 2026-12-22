import { useLocalSearchParams } from 'expo-router';

import JoinGroupScreenView from '@/components/groups/JoinGroupScreenView';

function getFirstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default function JoinGroupDeepLinkScreen() {
  const params = useLocalSearchParams<{ joinCode?: string | string[] }>();
  const joinCode = getFirstParam(params.joinCode);

  return <JoinGroupScreenView initialCode={joinCode} isDeepLink />;
}
