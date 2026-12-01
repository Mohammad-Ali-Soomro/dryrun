import { WebSocketServer } from "ws";

/**
 * Starts a local WebSocket server speaking the Gemini Live BidiGenerateContent
 * JSON frame protocol for deterministic Playwright smoke tests.
 */
export function startFakeLiveServer(port = 4199) {
  const wss = new WebSocketServer({ port, host: "127.0.0.1" });
  // 20ms of silence at 24kHz PCM16 (480 samples = 960 zero bytes)
  const silencePcm24kB64 = Buffer.alloc(960).toString("base64");
  const receivedFrames = [];

  wss.on("connection", (ws) => {
    let sentStep = false;

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString("utf8"));
      } catch {
        return;
      }
      receivedFrames.push(msg);

      if (msg.setup) {
        ws.send(JSON.stringify({ setupComplete: {} }));
        return;
      }

      if (msg.clientContent && !sentStep) {
        sentStep = true;
        setTimeout(() => {
          if (ws.readyState !== ws.OPEN) return;
          ws.send(
            JSON.stringify({
              toolCall: {
                functionCalls: [
                  {
                    id: "fake-call-1",
                    name: "board_write_text",
                    args: {
                      text: "Fake Live Verified: dist[B] = 2, dist[C] = 3",
                      style: "note",
                      color: "ink",
                    },
                  },
                ],
              },
            }),
          );

          ws.send(
            JSON.stringify({
              serverContent: {
                outputTranscription: {
                  text: "شاباش! اب B کے راستے C کا distance چیک کریں۔",
                  finished: true,
                },
                modelTurn: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "audio/pcm;rate=24000",
                        data: silencePcm24kB64,
                      },
                    },
                  ],
                },
                turnComplete: true,
              },
            }),
          );
        }, 120);
        return;
      }

      if (msg.toolResponse) {
        ws.send(
          JSON.stringify({
            serverContent: {
              outputTranscription: {
                text: "بہت خوب، اگلے step پر چلتے ہیں۔",
                finished: true,
              },
              turnComplete: true,
            },
          }),
        );
      }
    });
  });

  return {
    port,
    url: `http://127.0.0.1:${port}`,
    receivedFrames,
    close: () =>
      new Promise((resolve) => {
        wss.close(() => resolve());
      }),
  };
}
