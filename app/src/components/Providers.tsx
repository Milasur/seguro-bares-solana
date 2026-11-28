"use client";
import { useMemo } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { UnsafeBurnerWalletAdapter } from "@solana/wallet-adapter-unsafe-burner";
import { RPC_URL } from "@/lib/config";

export default function Providers({ children }: { children: React.ReactNode }) {
  // La billetera "burner" solo se activa para demos locales (NEXT_PUBLIC_BILLETERA_PRUEBA=1).
  const wallets = useMemo(
    () => (process.env.NEXT_PUBLIC_BILLETERA_PRUEBA === "1" ? [new PhantomWalletAdapter(), new UnsafeBurnerWalletAdapter()] : [new PhantomWalletAdapter()]),
    [],
  );
  return (
    <ConnectionProvider endpoint={RPC_URL}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
