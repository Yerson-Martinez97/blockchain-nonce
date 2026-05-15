const { ethers } = require("ethers");
require("dotenv").config();

async function simularAtascoProfesional() {
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const receptor = "0x0000000000000000000000000000000000000000";

  try {
    const nonceInicial = await provider.getTransactionCount(wallet.address, "latest");
    console.log(`🚀 Iniciando con Nonce: ${nonceInicial}`);

    // --- PASO 1: LA TX QUE BLOQUEA (GAS MÍNIMO) ---
    console.log("\n1. Enviando Tx Lenta (1 wei)...");
    const tx1 = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther("0.01"),
      nonce: nonceInicial,
      maxPriorityFeePerGas: 1n,
      maxFeePerGas: 1n,
    });
    console.log(`Hash Tx1: ${tx1.hash}`);

    await new Promise((r) => setTimeout(r, 2000));

    // --- PASO 2: LA TX EN COLA ---
    console.log("\n2. Enviando Tx Siguiente (Nonce + 1)...");
    const tx2 = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther("0.01"),
      nonce: nonceInicial + 1,
    });
    console.log(`Hash Tx2: ${tx2.hash}`);

    // --- PASO 3: CÁLCULO DINÁMICO DE RESCATE ---
    console.log("\n3. 🛠️ Calculando Gas para el Rescate...");
    
    // Obtenemos los precios actuales del mercado desde el nodo
    const feeData = await provider.getFeeData();
    
    // Incrementamos un 20% usando BigInt para no perder precisión
    // Formula: (valor * 120) / 100
    const priorityFeeRescate = (feeData.maxPriorityFeePerGas * 120n) / 100n;
    const maxFeeRescate = (feeData.maxFeePerGas * 120n) / 100n;

    console.log(`Gas Mercado: ${ethers.formatUnits(feeData.maxFeePerGas, "gwei")} gwei`);
    console.log(`Gas Rescate (+20%): ${ethers.formatUnits(maxFeeRescate, "gwei")} gwei`);

    const txRescate = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther("0.01"),
      nonce: nonceInicial, // Mismo nonce para sobreescribir
      maxPriorityFeePerGas: priorityFeeRescate,
      maxFeePerGas: maxFeeRescate,
    });

    console.log(`Hash Rescate enviado: ${txRescate.hash}`);

    // Esperar confirmaciones
    console.log("\nEsperando minado...");
    const [receiptRescate, receiptTx2] = await Promise.all([
      txRescate.wait(),
      tx2.wait()
    ]);

    console.log(`✅ Rescate confirmado en bloque: ${receiptRescate.blockNumber}`);
    console.log(`✅ Tx2 confirmada en bloque: ${receiptTx2.blockNumber}`);

  } catch (error) {
    console.error("Error:", error.message);
  }
}

simularAtascoProfesional();