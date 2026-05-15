const express = require("express");
const { ethers } = require("ethers");
require("dotenv").config();

const app = express();
app.use(express.json());

const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

const logTime = () => new Date().toLocaleTimeString();

app.post("/api/pagar", async (req, res) => {
  const { receptor, monto } = req.body;
  
  // Usamos AbortController para cancelar procesos pendientes
  const controller = new AbortController();
  const { signal } = controller;

  console.log(`\n[${logTime()}] 📥 PETICIÓN RECIBIDA...`);

  try {
    const currentNonce = await provider.getTransactionCount(wallet.address, "latest");

    // 1. Enviamos la transacción inicial
    const tx = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther(monto),
      nonce: currentNonce,
    });
    
    console.log(`[${logTime()}] 🚀 Tx1 enviada: ${tx.hash} (Nonce: ${currentNonce})`);

    // 2. Definimos la Promesa de Rescate con capacidad de cancelación
    const monitorRescate = new Promise((resolve, reject) => {
      const timeoutId = setTimeout(async () => {
        // Si la señal ya fue abortada (Tx1 terminó), no hacemos nada
        if (signal.aborted) return;

        console.log(`[${logTime()}] ⚠️ Tiempo agotado. Intentando reemplazar Tx1...`);
        
        try {
          const feeData = await provider.getFeeData();
          // Enviamos la misma transacción con más gas para REEMPLAZAR la anterior
          const txRescate = await wallet.sendTransaction({
            to: receptor,
            value: ethers.parseEther(monto),
            nonce: currentNonce,
            maxPriorityFeePerGas: (feeData.maxPriorityFeePerGas * 200n) / 100n, // +100%
            maxFeePerGas: (feeData.maxFeePerGas * 150n) / 100n,
          });

          console.log(`[${logTime()}] 🔥 Tx Rescate enviada: ${txRescate.hash}`);
          const receipt = await txRescate.wait();
          resolve(receipt);
        } catch (e) {
          reject(new Error("Error en rescate: " + e.message));
        }
      }, 10000); // 10 segundos de espera

      // Si la Tx1 se confirma, limpiamos el timeout para que no se ejecute el rescate
      signal.addEventListener("abort", () => {
        clearTimeout(timeoutId);
      });
    });

    // 3. Carrera: La primera que se confirme "gana"
    // Usamos Promise.any o controlamos manualmente cuál termina
    const finalReceipt = await Promise.race([
      tx.wait().then(receipt => {
        controller.abort(); // Cancelamos el rescate si la original gana
        return receipt;
      }),
      monitorRescate
    ]);

    console.log(`[${logTime()}] ✅ ÉXITO: Confirmada en bloque ${finalReceipt.blockNumber}`);

    res.json({
      status: "Success",
      hash_final: finalReceipt.hash,
      bloque: finalReceipt.blockNumber,
      nonce: currentNonce
    });

  } catch (error) {
    controller.abort(); // Asegurar limpieza en caso de error
    console.error(`[${logTime()}] ❌ ERROR: ${error.message}`);
    res.status(500).json({ status: "Error", message: error.message });
  }
});

app.listen(3000, () => console.log("🚀 API Síncrona Robusta en puerto 3000"));