import { STELLAR_NETWORK, CONTRACT_ID } from "@/lib/env";
import type { Account, ScVal } from "@stellar/stellar-sdk";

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
  const { Contract, TransactionBuilder, Keypair, Networks, nativeToScVal, scValToNative } = await import(
    "@stellar/stellar-sdk"
  );
  const client = await getSorobanClient();
  const contractId = getContractAddress();

  try {
    // Create a temporary keypair for building the transaction
    // This is just for transaction construction; we won't actually sign it
    const tempKeypair = Keypair.random();
    
    // Get the account details from RPC
    const sourceAccount = await (client as { getAccount: (key: string) => Promise<Account> }).getAccount(tempKeypair.publicKey());

    // Create contract instance and add operation
    const contract = new Contract(contractId);
    
    // Build the contract call operation with arguments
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

    // Build transaction
    const tx = new TransactionBuilder(sourceAccount, {
      fee: "100",
      networkPassphrase: STELLAR_NETWORK.networkPassphrase,
    })
      .addOperation(operation)
      .setTimeout(30)
      .build();

    // Prepare transaction (which includes simulation)
    const preparedTx = await (client as { prepareTransaction: (tx: unknown) => Promise<unknown> }).prepareTransaction(tx);

    // Extract result from prepared transaction
    const result = (preparedTx as { result?: { retval: ScVal } }).result?.retval;
    if (result) {
      return scValToNative(result);
    }
    return null;
  } catch (error) {
    console.error("Simulation error:", error);
    throw error;
  }
}
