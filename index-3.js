const { ethers } = require("ethers");
require("dotenv").config();

async function simularBloqueoYResolucion() {
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const receptor = "0x0000000000000000000000000000000000000000";

  try {
    const nonceBase = await provider.getTransactionCount(wallet.address, "latest");
    console.log(`\n[1] 🛠️ Preparando escenario con Nonce inicial: ${nonceBase}`);

    // --- TRANSACCIÓN 1: EL TAPÓN (GAS INSUFICIENTE) ---
    // Esta Tx tiene un gas tan bajo que los mineros la ignorarán.
    console.log("Enviando Tx1 (El Tapón)...");
    const tx1 = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther("0.01"),
      nonce: nonceBase,
      maxPriorityFeePerGas: 1n, // 1 wei
      maxFeePerGas: 1n,         // 1 wei
    });
    console.log(`   🔗 Hash Tx1 (Atascada): ${tx1.hash}`);

    // --- TRANSACCIÓN 2 Y 3: LAS DEPENDIENTES ---
    // Estas no se ejecutarán nunca mientras Tx1 no se resuelva.
    console.log("Enviando Tx2 y Tx3 (En cola de espera)...");
    const tx2 = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther("0.01"),
      nonce: nonceBase + 1,
    });
    const tx3 = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther("0.01"),
      nonce: nonceBase + 2,
    });
    console.log(`   🔗 Hash Tx2: ${tx2.hash}`);
    console.log(`   🔗 Hash Tx3: ${tx3.hash}`);

    console.log("\n⚠️ ESTADO ACTUAL: La cola está bloqueada por la Tx1.");
    console.log("Esperando 5 segundos para simular el atasco...");
    await new Promise(r => setTimeout(r, 5000));

    // --- LA SOLUCIÓN: CANCELAR O RESOLVER LA PRIMERA ---
    // Al enviar una Tx con el MISMO NONCE (nonceBase) pero mucho más gas,
    // la red descarta la Tx1 original y las otras 2 siguen bloqueadas 
    // hasta que esta nueva se mine.
    
    console.log("\n[2] ⚡ Ejecutando Rescate de la Tx1...");
    const feeData = await provider.getFeeData();

    // Opción A: Cancelar enviando 0 ETH a ti mismo
    // Opción B: Resolver la misma transacción con gas real
    const txRescate = await wallet.sendTransaction({
      to: wallet.address, // Cancelación enviando a uno mismo
      value: 0n,
      nonce: nonceBase, // El mismo que la Tx1
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas * 3n, // Gas agresivo
      maxFeePerGas: feeData.maxFeePerGas * 3n,
    });

    console.log(`   🔥 Tx de Rescate enviada: ${txRescate.hash}`);
    
    const receipt = await txRescate.wait();
    console.log(`\n[3] ✅ RESULTADO FINAL:`);
    console.log(`   - La Tx1 original fue ELIMINADA de la red.`);
    console.log(`   - La Tx de Rescate se confirmó en el bloque: ${receipt.blockNumber}`);
    console.log(`   - Las Tx2 y Tx3 ahora son libres de procesarse o fallar.`);

  } catch (error) {
    console.error("Error:", error.message);
  }
}

simularBloqueoYResolucion();