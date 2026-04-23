"use client";

import { useEffect, useRef, useState } from "react";

interface GameProps {
  playerName: string;
  onGameOver: (score: number) => void;
}

export default function Game({ playerName, onGameOver }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hitSoundRef = useRef<HTMLAudioElement | null>(null);
  
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [gameState, setGameState] = useState<"COUNTDOWN" | "PLAYING" | "PAUSED" | "GAMEOVER" | "WIN">("COUNTDOWN");
  const gameStateRef = useRef(gameState);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  const [countdown, setCountdown] = useState(3);
  const [redBricksCleared, setRedBricksCleared] = useState(0);
  const [time, setTime] = useState(0);
  const timeRef = useRef(0);
  const isSubmittingRef = useRef(false);
  const [rankings, setRankings] = useState<{ name: string; finishtime: string }[]>([]);

  // 구글 앱스 스크립트 웹 앱 URL
  const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyedB0DBRVs3nYIMO0UZVgM6tkOoPQx0yeklxY4RImNFRKX_MV47JeTZfZv2C4VcaTbWw/exec"; 

  const fetchRankings = async () => {
    try {
      const response = await fetch(SCRIPT_URL);
      const data = await response.json();
      if (Array.isArray(data)) {
        setRankings(data);
      }
    } catch (error) {
      console.error("Failed to fetch rankings:", error);
    }
  };

  const saveToSheets = async (finalTime: string) => {
    if (isSubmittingRef.current || !SCRIPT_URL) return;
    isSubmittingRef.current = true;
    
    try {
      const forcedTextTime = `'${finalTime}`;
      await fetch(SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: playerName,
          finishtime: forcedTextTime,
        }),
      });
      console.log("Data sent to Google Sheets successfully");
      
      // 전송 후 잠시 대기했다가 최신 랭킹 가져오기
      setTimeout(fetchRankings, 1500);
    } catch (error) {
      console.error("Failed to save to Google Sheets:", error);
      isSubmittingRef.current = false;
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Dedicated Timer Effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (gameState === "PLAYING") {
      interval = setInterval(() => {
        setTime((t) => {
          const newTime = t + 1;
          timeRef.current = newTime;
          return newTime;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [gameState]);

  const colors = [
    "#ffcccc", // Light Red (Index 0)
    "#ffe5cc", // Light Orange
    "#ffffcc", // Light Yellow
    "#ccf2ff", // Light Blue
    "#ccffcc", // Light Green
    "#e5ccff", // Light Purple
  ];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Game constants
    const paddleHeight = 15;
    const paddleWidth = 100;
    const ballRadius = 8;
    const brickRowCount = 5;
    const brickColumnCount = 8;
    const brickPadding = 10;
    const brickOffsetTop = 50;
    const brickOffsetLeft = 35;
    const brickWidth = (canvas.width - brickOffsetLeft * 2 - (brickColumnCount - 1) * brickPadding) / brickColumnCount;
    const brickHeight = 25;

    // Game variables
    let x = canvas.width / 2;
    let y = canvas.height - 30;
    let dx = 3;
    let dy = -3;
    let paddleX = (canvas.width - paddleWidth) / 2;
    let rightPressed = false;
    let leftPressed = false;

    // Initialize bricks with 30% probability for Light Red (#ffcccc)
    const bricks: { x: number; y: number; status: number; color: string }[][] = [];
    for (let c = 0; c < brickColumnCount; c++) {
      bricks[c] = [];
      for (let r = 0; r < brickRowCount; r++) {
        // 30% chance for index 0 (Light Red)
        const isRed = Math.random() < 0.3;
        const color = isRed ? colors[0] : colors[Math.floor(Math.random() * (colors.length - 1)) + 1];
        bricks[c][r] = { x: 0, y: 0, status: 1, color };
      }
    }

    // Audio setup (Run once)
    if (!audioRef.current) {
      audioRef.current = new Audio("/Hyper_Speed_Run.mp3");
      audioRef.current.loop = true;
      audioRef.current.volume = 0.2;
    }

    // Web Audio API for fallback beep
    const playBeep = () => {
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(800, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        oscillator.start();
        oscillator.stop(audioCtx.currentTime + 0.1);
      } catch (e) {
        console.error("Web Audio beep failed:", e);
      }
    };

    if (!hitSoundRef.current) {
      hitSoundRef.current = new Audio("/hit.mp3");
      hitSoundRef.current.volume = 0.4;
    }

    const startAudio = () => {
      if (audioRef.current) {
        audioRef.current.play().catch(e => console.error("BGM play failed:", e));
      }
    };

    const playHitSound = () => {
      if (hitSoundRef.current && hitSoundRef.current.readyState >= 2) {
        const sound = hitSoundRef.current.cloneNode() as HTMLAudioElement;
        sound.volume = 0.4;
        sound.play().catch(() => playBeep());
      } else {
        playBeep();
      }
    };

    const stopAudio = () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };

    // Confetti effect
    const launchConfetti = () => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js";
      script.onload = () => {
        (window as any).confetti({
          particleCount: 150,
          spread: 70,
          origin: { y: 0.6 },
          colors: ["#ff0000", "#ffa500", "#ffff00", "#008000", "#0000ff", "#4b0082", "#ee82ee"]
        });
      };
      document.body.appendChild(script);
    };

    // Countdown logic
    if (gameStateRef.current === "COUNTDOWN") {
      const timer = setInterval(() => {
        setCountdown((c) => {
          if (c <= 1) {
            clearInterval(timer);
            setGameState("PLAYING");
            startAudio();
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }

    const keyDownHandler = (e: KeyboardEvent) => {
      if (gameStateRef.current !== "PLAYING") return;
      if (e.key === "Right" || e.key === "ArrowRight") rightPressed = true;
      else if (e.key === "Left" || e.key === "ArrowLeft") leftPressed = true;
    };

    const keyUpHandler = (e: KeyboardEvent) => {
      if (e.key === "Right" || e.key === "ArrowRight") rightPressed = false;
      else if (e.key === "Left" || e.key === "ArrowLeft") leftPressed = false;
    };

    const touchHandler = (e: TouchEvent) => {
      if (gameStateRef.current !== "PLAYING") return;
      e.preventDefault(); // Prevent scrolling while playing
      const touch = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const touchX = (touch.clientX - rect.left) * scaleX;
      
      // Center paddle on touch point
      let newPaddleX = touchX - paddleWidth / 2;
      
      // Keep paddle within bounds
      if (newPaddleX < 0) newPaddleX = 0;
      if (newPaddleX > canvas.width - paddleWidth) newPaddleX = canvas.width - paddleWidth;
      
      paddleX = newPaddleX;
    };

    document.addEventListener("keydown", keyDownHandler, false);
    document.addEventListener("keyup", keyUpHandler, false);
    canvas.addEventListener("touchstart", touchHandler, { passive: false });
    canvas.addEventListener("touchmove", touchHandler, { passive: false });

    const collisionDetection = () => {
      if (gameStateRef.current !== "PLAYING") return;

      for (let c = 0; c < brickColumnCount; c++) {
        for (let r = 0; r < brickRowCount; r++) {
          const b = bricks[c][r];
          if (b.status === 1) {
            if (x > b.x && x < b.x + brickWidth && y > b.y && y < b.y + brickHeight) {
              dy = -dy;
              b.status = 0;
              setScore((s) => s + 10);
              
              // Play hit sound
              playHitSound();

              // Win condition: Clear 3 light red blocks
              if (b.color === colors[0]) {
                setRedBricksCleared((count) => {
                  const newCount = count + 1;
                  if (newCount >= 3) {
                    const finalTimeFormatted = formatTime(timeRef.current);
                    setGameState("WIN");
                    stopAudio();
                    launchConfetti();
                    saveToSheets(finalTimeFormatted);
                  }
                  return newCount;
                });
              }
            }
          }
        }
      }
    };

    const drawBall = () => {
      ctx.beginPath();
      ctx.arc(x, y, ballRadius, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.closePath();
    };

    const drawPaddle = () => {
      ctx.beginPath();
      ctx.roundRect(paddleX, canvas.height - paddleHeight - 10, paddleWidth, paddleHeight, 5);
      ctx.fillStyle = "#004b9b";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.stroke();
      ctx.closePath();
    };

    const drawBricks = () => {
      for (let c = 0; c < brickColumnCount; c++) {
        for (let r = 0; r < brickRowCount; r++) {
          if (bricks[c][r].status === 1) {
            const brickX = c * (brickWidth + brickPadding) + brickOffsetLeft;
            const brickY = r * (brickHeight + brickPadding) + brickOffsetTop;
            bricks[c][r].x = brickX;
            bricks[c][r].y = brickY;
            ctx.beginPath();
            ctx.roundRect(brickX, brickY, brickWidth, brickHeight, 4);
            ctx.fillStyle = bricks[c][r].color;
            ctx.fill();
            ctx.closePath();
          }
        }
      }
    };

    const draw = () => {
      if (gameStateRef.current !== "PLAYING") return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawBricks();
      drawBall();
      drawPaddle();
      collisionDetection();

      // Wall collision
      if (x + dx > canvas.width - ballRadius || x + dx < ballRadius) {
        dx = -dx;
      }
      if (y + dy < ballRadius) {
        dy = -dy;
      } else if (y + dy > canvas.height - ballRadius - 20) {
        if (x > paddleX && x < paddleX + paddleWidth) {
          dy = -dy;
          // Add some variety based on where it hits the paddle
          const hitPoint = (x - (paddleX + paddleWidth / 2)) / (paddleWidth / 2);
          dx = hitPoint * 4;
        } else {
          // Ball fell down
          if (gameStateRef.current === "PLAYING") {
            setLives((l) => {
              if (l <= 1) {
                setGameState("GAMEOVER");
                stopAudio();
                return 0;
              }
              // Reset position
              x = canvas.width / 2;
              y = canvas.height - 30;
              dx = 3;
              dy = -3;
              paddleX = (canvas.width - paddleWidth) / 2;
              return l - 1;
            });
          }
        }
      }

      // Paddle movement
      if (rightPressed && paddleX < canvas.width - paddleWidth) {
        paddleX += 7;
      } else if (leftPressed && paddleX > 0) {
        paddleX -= 7;
      }

      x += dx;
      y += dy;

      requestAnimationFrame(draw);
    };

    const animationId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animationId);
      document.removeEventListener("keydown", keyDownHandler);
      document.removeEventListener("keyup", keyUpHandler);
      canvas.removeEventListener("touchstart", touchHandler);
      canvas.removeEventListener("touchmove", touchHandler);
    };
  }, [gameState]);

  return (
    <div className="flex flex-col items-center justify-center space-y-6 w-full max-w-2xl mx-auto p-4 bg-white/10 backdrop-blur-md rounded-[32px] border border-white/20 shadow-2xl relative">
      
      {/* Header Info */}
      <div className="flex justify-between w-full px-6 py-4 bg-white/5 rounded-2xl items-center">
        <div className="flex flex-col">
          <span className="text-[10px] text-blue-200/50 uppercase tracking-widest font-bold">Player</span>
          <span className="text-lg font-bold">{playerName}</span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[10px] text-blue-200/50 uppercase tracking-widest font-bold">Time</span>
          <span className="text-2xl font-mono font-black text-white">{formatTime(time)}</span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[10px] text-blue-200/50 uppercase tracking-widest font-bold">Score</span>
          <span className="text-2xl font-black text-blue-300">{score}</span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-[10px] text-blue-200/50 uppercase tracking-widest font-bold">Lives</span>
          <div className="flex space-x-1">
            {[...Array(3)].map((_, i) => (
              <span key={i} className={`text-xl ${i < lives ? "text-red-400" : "text-white/10"}`}>
                ♥
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Game Canvas Container */}
      <div className="relative rounded-2xl overflow-hidden bg-black/40 border border-white/10 shadow-inner">
        <canvas
          ref={canvasRef}
          width={600}
          height={400}
          className="max-w-full h-auto cursor-none"
        />

        {/* Overlays */}
        {gameState === "COUNTDOWN" && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <span className="text-8xl font-black text-white animate-ping">
              {countdown}
            </span>
          </div>
        )}

        {gameState === "PAUSED" && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-md flex flex-col items-center justify-center space-y-6">
            <h2 className="text-5xl font-black text-white tracking-widest">PAUSED</h2>
            <button
              onClick={() => setGameState("PLAYING")}
              className="px-10 py-4 bg-white text-blue-900 font-bold rounded-2xl hover:scale-105 transition-transform"
            >
              RESUME GAME
            </button>
          </div>
        )}

        {gameState !== "PLAYING" && gameState !== "COUNTDOWN" && gameState !== "PAUSED" && (
          <div className="absolute inset-0 bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center space-y-3 p-4 text-center animate-in zoom-in duration-500 overflow-y-auto">
            <div className="space-y-1">
              <h2 className={`text-3xl font-black tracking-tight ${gameState === "WIN" ? "text-green-400 drop-shadow-[0_0_15px_rgba(74,222,128,0.5)]" : "text-red-500"}`}>
                {gameState === "WIN" ? "MISSION SUCCESS!" : "GAME MISSION FAILED"}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 w-full max-w-xs">
              <div className="bg-white/5 p-2 rounded-xl border border-white/10 text-center">
                <p className="text-[9px] text-white/40 uppercase font-bold">Score</p>
                <p className="text-xl font-black text-blue-300">{score}</p>
              </div>
              <div className="bg-white/5 p-2 rounded-xl border border-white/10 text-center">
                <p className="text-[9px] text-white/40 uppercase font-bold">Time</p>
                <p className="text-xl font-black text-white">{formatTime(time)}</p>
              </div>
            </div>

            {/* Ranking Section */}
            {gameState === "WIN" && (
              <div className="w-full max-w-xs bg-white/5 rounded-xl border border-white/10 p-2 space-y-1.5">
                <h3 className="text-[9px] font-bold text-blue-300 uppercase tracking-widest text-center border-b border-white/10 pb-1">
                  🏆 TOP 3
                </h3>
                <div className="space-y-1">
                  {rankings.length > 0 ? (
                    rankings.map((rank, index) => (
                      <div key={index} className="flex justify-between items-center bg-white/5 px-3 py-1 rounded-lg">
                        <div className="flex items-center gap-2">
                          <span className={`w-3.5 h-3.5 flex items-center justify-center rounded-full text-[8px] font-bold ${
                            index === 0 ? "bg-yellow-500 text-black" : 
                            index === 1 ? "bg-gray-300 text-black" : 
                            "bg-amber-600 text-black"
                          }`}>
                            {index + 1}
                          </span>
                          <span className="text-[11px] font-medium text-white truncate max-w-[80px]">{rank.name}</span>
                        </div>
                        <span className="text-[11px] font-mono text-blue-200">{rank.finishtime}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[9px] text-white/30 text-center animate-pulse py-1">Loading...</p>
                  )}
                </div>
              </div>
            )}

            <div className="w-full max-w-xs pt-1">
              <button
                onClick={() => window.location.reload()}
                className="w-full py-2.5 bg-white text-blue-900 font-bold rounded-xl hover:bg-blue-50 transition-colors shadow-lg text-xs"
              >
                처음 화면으로
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Control Bar */}
      <div className="flex justify-between w-full px-2 items-center">
        <div className="flex space-x-2">
          <button 
            onClick={() => {
              if (gameState === "PLAYING") setGameState("PAUSED");
              else if (gameState === "PAUSED") setGameState("PLAYING");
            }}
            disabled={gameState !== "PLAYING" && gameState !== "PAUSED"}
            className="px-4 py-3 bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold rounded-xl border border-white/10 transition-all flex items-center gap-2 disabled:opacity-30"
          >
            {gameState === "PAUSED" ? "▶ RESUME" : "II PAUSE"}
          </button>
          
          <button 
            onClick={() => window.location.reload()}
            className="px-4 py-3 bg-blue-500/20 hover:bg-blue-500/30 text-blue-200 text-[10px] font-bold rounded-xl border border-blue-500/20 transition-all flex items-center gap-2"
          >
            ↺ RESTART
          </button>

          <button 
            onClick={() => window.location.reload()}
            className="px-4 py-3 bg-red-500/20 hover:bg-red-500/30 text-red-300 text-[10px] font-bold rounded-xl border border-red-500/20 transition-all flex items-center gap-2"
          >
            ✖ EXIT
          </button>
        </div>
        
        <div className="flex flex-col items-end">
          <div className="text-[10px] text-blue-200/30 uppercase tracking-[0.2em] font-bold">
            Red Blocks: <span className="text-blue-300">{redBricksCleared}/3</span>
          </div>
          <div className="text-[8px] text-white/20 uppercase tracking-widest mt-1">
            Arrow Keys or Touch/Swipe to Move
          </div>
        </div>
      </div>
    </div>
  );
}
