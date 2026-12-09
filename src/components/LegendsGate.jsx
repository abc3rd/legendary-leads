// LegendsGate (Prompt 57 E): the app is public, the Legends database is members-only.
// Asks the server (checkLegendsAccess) and shows the children only when it says open.
// The server functions check again on every database read, so hiding here is not the only lock.
import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Lock, Loader2 } from 'lucide-react';

export async function fetchLegendsAccess(invoke = (n, b) => base44.functions.invoke(n, b)) {
  try {
    const res = await invoke('checkLegendsAccess', {});
    return res?.data?.open === true ? res.data : { open: false, reason: res?.data?.reason || 'no_membership' };
  } catch (e) {
    return { open: false, reason: 'error' }; // fail closed
  }
}

export default function LegendsGate({ children, compact = false, invoke }) {
  const [state, setState] = useState({ loading: true, open: false });
  useEffect(() => {
    let live = true;
    fetchLegendsAccess(invoke).then(d => { if (live) setState({ loading: false, ...d }); });
    return () => { live = false; };
  }, [invoke]);

  if (state.loading) {
    return (
      <div data-testid="legends-checking" className="flex items-center justify-center p-8" style={{ color: '#9ea7b5' }}>
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }
  if (!state.open) {
    return (
      <div data-testid="legends-locked" className={`rounded-2xl ${compact ? 'p-4' : 'p-8 m-6'} text-center`}
        style={{ background: 'rgba(234,0,234,0.06)', border: '1px solid rgba(234,0,234,0.3)', color: '#fff' }}>
        <Lock className="h-6 w-6 mx-auto mb-2" style={{ color: '#ea00ea' }} />
        <h2 className="text-lg font-bold">The Legends database is for members</h2>
        <p className="text-sm mt-1" style={{ color: '#d7dde5' }}>
          It opens with an active Glytch subscription or a founder account. Sign in with the email you bought with.
        </p>
      </div>
    );
  }
  return <div data-testid="legends-open">{children}</div>;
}
