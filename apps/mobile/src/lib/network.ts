import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

export function useNetworkStatus(): { isOnline: boolean; isChecking: boolean } {
  const [isOnline, setIsOnline] = useState(true);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const connected = Boolean(state.isConnected) && state.isInternetReachable !== false;
      setIsOnline(connected);
      setIsChecking(false);
    });

    void NetInfo.fetch().then((state) => {
      const connected = Boolean(state.isConnected) && state.isInternetReachable !== false;
      setIsOnline(connected);
      setIsChecking(false);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  return { isOnline, isChecking };
}
