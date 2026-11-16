// The only part that needs a wallet. Everything else works without one.
import { createWalletClient, custom, keccak256, concat, toHex, type Hex } from 'viem';
import { deskAbi, registryAbi } from './abi.ts';
import type { Config } from './model.ts';

declare global { interface Window { ethereum?: any } }

export const hasWallet = () => typeof window !== 'undefined' && !!window.ethereum;

export async function connect(cfg: Config): Promise<`0x${string}`> {
  if (!hasWallet()) throw new Error('No wallet found in this browser. You can still check anything for free.');
  const [account] = await window.ethereum.request({ method: 'eth_requestAccounts' });
  const want = '0x' + cfg.chainId.toString(16);
  const have = await window.ethereum.request({ method: 'eth_chainId' });
  if (have !== want) await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] });
  return account;
}

const walletFor = (cfg: Config, account: `0x${string}`) =>
  createWalletClient({ account, chain: { id: cfg.chainId, name: cfg.chainName, nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: { default: { http: cfg.rpcs } } }, transport: custom(window.ethereum) });

/** A reference is stored as keccak256(salt + text) so nobody can guess it back from the chain. The salt stays with the issuer. */
export function saltedReference(text: string): { salt: Hex; ref: Hex } | null {
  if (!text.trim()) return null;
  const salt = toHex(crypto.getRandomValues(new Uint8Array(32)));
  return { salt, ref: keccak256(concat([salt, toHex(new TextEncoder().encode(text))])) };
}

export async function issue(cfg: Config, account: `0x${string}`, a: { ruleId: Hex; input: number; askedMask: number; wording: number; issuerRef: Hex; price: bigint }): Promise<Hex> {
  return walletFor(cfg, account).writeContract({
    address: cfg.desk, abi: deskAbi, functionName: 'issue',
    args: [a.ruleId, a.input, a.askedMask, a.wording, a.issuerRef, a.price], value: a.price,
  });
}
export async function withdraw(cfg: Config, account: `0x${string}`, ruleId: Hex): Promise<Hex> {
  return walletFor(cfg, account).writeContract({ address: cfg.desk, abi: deskAbi, functionName: 'withdraw', args: [ruleId, account] });
}
export async function setPrice(cfg: Config, account: `0x${string}`, ruleId: Hex, price: bigint): Promise<Hex> {
  return walletFor(cfg, account).writeContract({ address: cfg.desk, abi: deskAbi, functionName: 'setPrice', args: [ruleId, price] });
}
export async function supersede(cfg: Config, account: `0x${string}`, ruleId: Hex, effective: bigint, successor: Hex): Promise<Hex> {
  return walletFor(cfg, account).writeContract({ address: cfg.registry, abi: registryAbi, functionName: 'supersede', args: [ruleId, effective, successor] });
}
