import React, { useEffect, useRef } from 'react';

interface AudioVisualizerProps {
  isActive: boolean;
  volume: number; // 0-255 approx range from analyser
}

const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ isActive, volume }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Configuration
    const barCount = 40;
    const barWidth = 4;
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    const render = () => {
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!isActive) {
         // Idle state: gentle breathing circle
         const time = Date.now() / 1000;
         const radius = 30 + Math.sin(time * 2) * 2;
         
         // Outer faint ring
         ctx.beginPath();
         ctx.arc(centerX, centerY, radius + 10, 0, 2 * Math.PI);
         ctx.fillStyle = 'rgba(249, 115, 22, 0.05)'; // Orange-500 very low opacity
         ctx.fill();

         // Inner breathing circle
         ctx.beginPath();
         ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
         ctx.fillStyle = 'rgba(249, 115, 22, 0.1)'; 
         ctx.fill();
         
         // Center dot
         ctx.beginPath();
         ctx.arc(centerX, centerY, 6, 0, 2 * Math.PI);
         ctx.fillStyle = '#f97316'; // Orange-500
         ctx.fill();
         
         animationRef.current = requestAnimationFrame(render);
         return;
      }

      // Active state: Radiating bars
      const time = Date.now() / 1000;
      
      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI * 2;
        // Create a wave effect
        const wave = Math.sin(time * 8 + i) * 0.5 + 0.5; 
        // Scale by volume
        const normalizedVol = Math.min(volume / 40, 2.0); 
        
        const height = 25 + (normalizedVol * 60 * wave) + (normalizedVol * 30);
        
        const x = centerX + Math.cos(angle) * 50;
        const y = centerY + Math.sin(angle) * 50;
        
        const endX = centerX + Math.cos(angle) * (50 + height);
        const endY = centerY + Math.sin(angle) * (50 + height);

        // Gradient
        const gradient = ctx.createLinearGradient(x, y, endX, endY);
        gradient.addColorStop(0, '#f97316'); // Orange-500
        gradient.addColorStop(1, '#fbbf24'); // Amber-400

        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(endX, endY);
        ctx.strokeStyle = gradient;
        ctx.lineWidth = barWidth;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Inner glow
      const glowRadius = 40 + (volume / 255) * 30;
      const gradient = ctx.createRadialGradient(centerX, centerY, 10, centerX, centerY, glowRadius);
      gradient.addColorStop(0, 'rgba(249, 115, 22, 0.4)');
      gradient.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(centerX, centerY, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      animationRef.current = requestAnimationFrame(render);
    };

    render();

    return () => cancelAnimationFrame(animationRef.current);
  }, [isActive, volume]);

  return (
    <canvas 
      ref={canvasRef} 
      width={500} 
      height={500} 
      className="w-full max-w-[400px] h-auto aspect-square mx-auto opacity-90"
    />
  );
};

export default AudioVisualizer;