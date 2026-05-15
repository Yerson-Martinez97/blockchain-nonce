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
  const controller = new AbortController();

  // Estado local para evitar ejecuciones múltiples
  let txFinalizada = false;

  try {
    const currentNonce = await provider.getTransactionCount(
      wallet.address,
      "latest",
    );

    // 1. Ejecución de la primera transacción
    const tx1 = await wallet.sendTransaction({
      to: receptor,
      value: ethers.parseEther(monto),
      nonce: currentNonce,
    });
    console.log(`[${logTime()}] 🚀 Tx1 enviada: ${tx1.hash}`);

    // 2. Definimos el "Rescate" como una función controlada
    const ejecutarRescate = async () => {
      if (txFinalizada) return; // Si Tx1 ya se confirmó, abortamos rescate

      console.log(
        `[${logTime()}] ⚡ Forzando cancelación de Tx1 y ejecutando reemplazo...`,
      );
      const feeData = await provider.getFeeData();

      const tx2 = await wallet.sendTransaction({
        to: receptor,
        value: ethers.parseEther(monto),
        nonce: currentNonce, // MISMO NONCE para invalidar la Tx1
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas * 2n, // Doble de prioridad
        maxFeePerGas: feeData.maxFeePerGas * 2n,
      });

      return await tx2.wait();
    };

    // 3. Temporizador de seguridad (Si Tx1 no responde en X tiempo, la "matamos")
    const timeoutRescate = new Promise((resolve, reject) => {
      setTimeout(async () => {
        try {
          if (!txFinalizada) {
            const receipt = await ejecutarRescate();
            resolve(receipt);
          }
        } catch (e) {
          reject(e);
        }
      }, 8000); // Forzamos el rescate tras 8 segundos
    });

    // 4. Carrera de confirmación
    const finalReceipt = await Promise.race([
      tx1.wait().then((r) => {
        txFinalizada = true; // Bloqueamos el rescate
        return r;
      }),
      timeoutRescate,
    ]);

    txFinalizada = true; // Aseguramos que nada más se ejecute

    res.json({
      status: "Success",
      hash: finalReceipt.hash,
      bloque: finalReceipt.blockNumber,
    });
  } catch (error) {
    txFinalizada = true;
    console.error(`[${logTime()}] ❌ Fallo crítico: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});
app.listen(3000, () => console.log("🚀 API Síncrona Robusta en puerto 3000"));
