import { createContext, useContext } from 'react';

type Account = { email: string | null; userId: string | null; onAccount: () => void };
/** Who is signed in, if anyone. `onAccount` opens the sign-in screen. */
export const AccountContext = createContext<Account>({ email: null, userId: null, onAccount: () => {} });
export const useAccount = () => useContext(AccountContext);
