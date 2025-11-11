import { useEffect, useState } from 'react';
import type { Observable } from 'rxjs';

export const useObservable = <T>(observable: Observable<T> | undefined, initialValue?: T): T | undefined => {
  const [value, setValue] = useState<T | undefined>(initialValue);

  useEffect(() => {
    if (!observable) {
      return;
    }
    const subscription = observable.subscribe(setValue);
    return () => {
      subscription.unsubscribe();
    };
  }, [observable]);

  return value;
};
