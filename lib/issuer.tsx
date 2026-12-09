import { Observe } from 'expo-observe';
import { scenario } from './rehearsal';
import Storage from "expo-sqlite/kv-store";
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createIssuer } from "./card-service";

const issuer = createIssuer(Storage);

type IssuerState = {
  frozen: boolean;
  ready: boolean;
  pending: boolean;
  error: string | null;
  change: (frozen: boolean) => Promise<void>;
  reload: () => Promise<void>;
  clearError: () => void;
  resetRehearsal: () => Promise<void>;
};

const IssuerContext = createContext<IssuerState | null>(null);

export function IssuerProvider({ children }: PropsWithChildren) {
  const [frozen, setFrozen] = useState(false);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const generation = useRef(0);
  const feedbackId = useRef(0);

  const reload = useCallback(async () => {
    try {
      setFrozen(issuer.read());
      setReady(true);
      setLoadError(null);
      setRequestError(null);
    } catch {
      setReady(false);
      setLoadError("We couldn’t load your card status.");
    }
  }, []);

  useEffect(() => {
    void reload();
    return () => {
      generation.current += 1;
      inFlight.current = false;
    };
  }, [reload]);

  const clearError = useCallback(() => {
    feedbackId.current += 1;
    setRequestError(null);
  }, []);

  async function change(desired: boolean) {
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    const operation = generation.current;
    const feedback = feedbackId.current;
    setPending(true);
    setRequestError(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 720));
      if (operation !== generation.current) return;
      if (desired) Observe.logEvent('card.freeze_requested');
      const result = issuer.change(desired, scenario() === 'card');
      // a definite issuer rejection is shown to the person and retryable, so it is an event, not an error.
      if (!result.confirmed) Observe.logEvent('card.freeze_rejected');
      setFrozen(result.frozen);
      if (!result.confirmed && feedback === feedbackId.current) {
        setRequestError("We couldn’t freeze your card. Purchases are still enabled.");
      }
    } catch {
      // reload the issuer before displaying a confirmed status after a storage error.
      await reload();
      if (feedback === feedbackId.current) {
        setRequestError("We couldn’t update your card. Please try again.");
      }
    } finally {
      if (operation === generation.current) {
        inFlight.current = false;
        setPending(false);
      }
    }
  }

  const resetRehearsal = useCallback(async () => {
    generation.current += 1;
    inFlight.current = false;
    setPending(false);
    try {
      issuer.reset();
    } catch {
      setReady(false);
      setLoadError("We couldn’t reset the demo card.");
      return;
    }
    await reload();
  }, [reload]);

  return (
    <IssuerContext.Provider
      value={{ frozen, ready, pending, error: ready ? requestError : loadError, change, reload, clearError, resetRehearsal }}
    >
      {children}
    </IssuerContext.Provider>
  );
}

export function useIssuer() {
  const issuerState = useContext(IssuerContext);
  if (!issuerState) throw new Error("useIssuer requires IssuerProvider");
  return issuerState;
}
