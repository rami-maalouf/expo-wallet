import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { LoadState, Page } from '../components/UI';
import { useIssuer } from '../lib/issuer';

import { setScenario } from '../lib/rehearsal';

export default function RehearsalReset() {
  const { fault } = useLocalSearchParams();
  const { resetRehearsal, ready, error } = useIssuer();
  const [finished, setFinished] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let mounted = true;
    setScenario(fault);
    void resetRehearsal().then(() => {
      if (mounted) setFinished(true);
    });
    return () => { mounted = false; };
  }, [resetRehearsal, attempt, fault]);

  useEffect(() => {
    if (finished && ready && !error) router.dismissTo("/");
  }, [finished, ready, error]);

  return (
    <Page>
      <Stack.Screen options={{ headerShown: false }} />
      <LoadState error={finished ? error : null} retry={() => {
        setFinished(false);
        setAttempt(value => value + 1);
      }} />
    </Page>
  );
}
