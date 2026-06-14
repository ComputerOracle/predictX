import { STELLAR_NETWORK, CONTRACT_ID } from "@/lib/env";
import type { Account } from "@stellar/stellar-sdk";

let rpcClient: unknown = null;

export async function getSorobanClient(): Promise<unknown> {
  if (!rpcClient) {
    const { rpc } = await import("@stellar/stellar-sdk");
    rpcClient = new rpc.Server(STELLAR_NETWORK.rpcUrl);
  }
  return rpcClient;
}

export function getContractAddress(): string {
  if (!CONTRACT_ID) {
    throw new Error(
      "CONTRACT_ID not configured. Please set NEXT_PUBLIC_CONTRACT_ID in .env.local"
    );
  }
  return CONTRACT_ID;
}

export interface InvokeContractOptions {
  method: string;
  args?: unknown[];
  signers?: unknown[];
}

export async function simulateContractCall(
  method: string,
  args: unknown[] = []
): Promise<unknown> {
  const {
    Contract,
    TransactionBuilder,
    Keypair,
    nativeToScVal,
    scValToNative,
  } = await import("@stellar/stellar-sdk");

  const client = await getSorobanClient();
  const contractId = getContractAddress();

  try {
    const tempKeypair = Keypair.random();

    const sourceAccount = await (
      client as {
        getAccount: (key: string) => Promise<Account>;
      }
    ).getAccount(tempKeypair.publicKey());

    const contract = new Contract(contractId);

    const operation = contract.call(
      method,
      ...args.map((arg) => {
        if (typeof arg === "string") {
          return nativeToScVal(arg, { type: "string" });
        }
        if (typeof arg === "number") {
          return nativeToScVal(arg, { type: "u64" });
        }
        if (Array.isArray(arg)) {
          return nativeToScVal(arg, { type: "vec" });
        }
        return nativeToScVal(arg);
      })
    );

    const tx = new TransactionBuilder(sourceAccount, {
      fee: "100",
      networkPassphrase: STELLAR_NETWORK.networkPassphrase,
    })
      .addOperation(operation)
      .setTimeout(30)
      .build();

    const preparedTx = await (
      client as {
        prepareTransaction: (tx: unknown) => Promise<unknown>;
      }
    ).prepareTransaction(tx);

   const result = (
  preparedTx as {
    result?: { retval: Parameters<typeof scValToNative>[0] };
  }
).result?.retval;

    if (result) {
      return scValToNative(result);
    }

    return null;
  } catch (error) {
    console.error("Simulation error:", error);
    throw error;
  }
}