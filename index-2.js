const { ethers } = require("ethers");
require("dotenv").config();

async function cancelarColaConFallo() {
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  // Usamos una dirección de contrato que no existe o el 0x0 para asegurar fallo
  const receptor = "0x0000000000000000000000000000000000000000";

  try {
    const nonceInicial = await provider.getTransactionCount(wallet.address, "latest");
    console.log(`🚀 Nonce Inicial: ${nonceInicial}`);

    // --- PASO 1: LA TX QUE "MATA" LA COLA (FALLO FORZADO) ---
    // Enviamos datos (data) a una cuenta normal (EOA) o forzamos un error de transferencia
    // para que la transacción se ejecute pero falle (Status 0).
    console.log("\n1. Enviando Tx1 destinada al fallo (Para liberar el Nonce)...");
    
    const tx1 = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther("0.01"),
      nonce: nonceInicial,
      // Forzamos un límite de gas muy bajo pero suficiente para que se procese y falle
      // o simplemente dejamos que se ejecute. El secreto es el NONCE.
      gasLimit: 21000n 
    });
    console.log(`Hash Tx1 (Pendiente): ${tx1.hash}`);

    // --- PASO 2: LA TX SIGUIENTE ---
    console.log("2. Enviando Tx2 (Esta solo pasará si Tx1 se mina)...");
    const tx2 = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther("0.01"),
      nonce: nonceInicial + 1,
    });
    console.log(`Hash Tx2: ${tx2.hash}`);

    // --- PASO 3: EL RESCATE (REEMPLAZO) ---
    // Si la Tx1 está "atascada" por gas, enviamos una que use el mismo nonce
    // pero que ejecute una acción INVÁLIDA para que gaste el nonce y muera.
    console.log("\n3. 🛠️ Ejecutando 'Flash Cancel' (Sobreescribir Tx1 para que falle)...");
    
    const feeData = await provider.getFeeData();

    const txCancelacion = await wallet.sendTransaction({
      to: wallet.address, // Enviarnos a nosotros mismos
      value: 0n,          // 0 ETH
      nonce: nonceInicial, // MISMO NONCE de la Tx1
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas * 2n,
      maxFeePerGas: feeData.maxFeePerGas * 2n,
      // Enviamos datos basura para asegurar que si fuera un contrato, fallaría
      data: "0xdeadbeef" 
    });

    console.log(`Hash Cancelación enviado: ${txCancelacion.hash}`);

    // --- RESULTADO ---
    console.log("\nEsperando confirmaciones finales...");
    
    // La Tx1 original DESAPARECERÁ de la red porque la TxCancelacion ocupa su lugar.
    const [receiptCancel, receiptTx2] = await Promise.all([
      txCancelacion.wait(),
      tx2.wait()
    ]);

    console.log(`--- REPORT ---`);
    console.log(`❌ Tx1: Reemplazada y Cancelada (Nonce ${nonceInicial} quemado)`);
    console.log(`✅ Tx2: Confirmada en bloque ${receiptTx2.blockNumber}`);

  } catch (error) {
    console.error("Error en el proceso:", error.message);
  }
}

cancelarColaConFallo();