import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

export interface SubtituloItem {
  inicio: number;
  fin: number;
  texto: string;
}

export interface CapsulaProps {
  titulo: string;
  curso: string;
  tagline: string;
  creditoNombre: string;
  creditoCargo: string;
  textoPaso: string;
  avatarVideo: string;
  audioSolo?: string;
  duracionAvatarSeg: number;
  incluirAviso: boolean;
  cortinilla: string;
  tipoBanner?: 'v1' | 'v2';
  retrasoBannerSeg?: number;
  filtroColor?: 'calido' | 'neutro' | 'alto_contraste' | 'ninguno';
  mostrarSubtitulos?: boolean;
  subtitulos: SubtituloItem[];
}

const fontStyles = `
@font-face {
  font-family: 'Poppins';
  src: url('${staticFile('Poppins-Regular.ttf')}') format('truetype');
  font-weight: 400;
}
@font-face {
  font-family: 'Poppins';
  src: url('${staticFile('Poppins-Bold.ttf')}') format('truetype');
  font-weight: 700;
}
@font-face {
  font-family: 'Poppins';
  src: url('${staticFile('Poppins-ExtraBold.ttf')}') format('truetype');
  font-weight: 800;
}
`;

function resolverFiltroCss(filtro?: string): string | undefined {
  if (filtro === 'calido') return 'saturate(1.08) contrast(1.03) sepia(0.08)';
  if (filtro === 'alto_contraste') return 'contrast(1.14) saturate(1.06)';
  if (filtro === 'neutro') return 'saturate(0.95) contrast(1.02)';
  return undefined;
}

export const CapsulaUnidrogas: React.FC<CapsulaProps> = ({
  titulo,
  curso,
  tagline,
  creditoNombre,
  creditoCargo,
  textoPaso,
  avatarVideo,
  audioSolo = '',
  duracionAvatarSeg,
  incluirAviso,
  cortinilla,
  tipoBanner = 'v1',
  retrasoBannerSeg = 0.3,
  filtroColor = 'ninguno',
  mostrarSubtitulos = true,
  subtitulos,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const esVertical = height > width;

  const introFrames = Math.round(2.8 * fps);
  const avisoIniFrames = incluirAviso ? Math.round(3.0 * fps) : 0;
  const cortinillaFrames = Math.round(2.2 * fps);
  const avatarFrames = Math.round(Math.max(4, duracionAvatarSeg) * fps);
  const avisoFinFrames = incluirAviso ? Math.round(2.5 * fps) : 0;
  const outroFrames = Math.round(2.8 * fps);

  const avisoIniStart = introFrames;
  const cortinillaStart = avisoIniStart + avisoIniFrames;
  const avatarStart = cortinillaStart + cortinillaFrames;
  const avisoFinStart = avatarStart + avatarFrames;
  const outroStart = avisoFinStart + avisoFinFrames;

  const introScale = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const introOpacity = interpolate(frame, [introFrames - 12, introFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const fAv = frame - avatarStart;
  const tAv = fAv / fps;
  const bannerStartSeg = Math.max(0.2, Number(retrasoBannerSeg) || 0.3);
  const bannerEndSeg = tipoBanner === 'v2' ? bannerStartSeg + 2.8 : bannerStartSeg + 3.9;

  const bannerIn = spring({ frame: Math.max(0, fAv - Math.round(bannerStartSeg * fps)), fps, config: { damping: 15 } });
  const bannerOut = interpolate(tAv, [bannerEndSeg - 0.5, bannerEndSeg], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const bannerX = interpolate(bannerIn, [0, 1], [-520, 0]);

  const credIn = spring({ frame: Math.max(0, fAv - 15), fps, config: { damping: 16 } });
  const credOut = interpolate(tAv, [3.5, 4.0], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const pasoStart = Math.max(4.4, duracionAvatarSeg * 0.48);
  const pasoEnd = Math.min(duracionAvatarSeg - 0.4, pasoStart + 3.6);
  const pasoIn = spring({ frame: Math.max(0, fAv - Math.round(pasoStart * fps)), fps, config: { damping: 15 } });
  const pasoOut = interpolate(tAv, [pasoEnd - 0.4, pasoEnd], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const isoStart = Math.max(bannerEndSeg + 0.3, duracionAvatarSeg * 0.52);
  const isoEnd = Math.min(duracionAvatarSeg - 0.3, isoStart + 3.4);
  const isoOpacity =
    tAv >= isoStart && tAv <= isoEnd
      ? interpolate(tAv, [isoStart, isoStart + 0.4, isoEnd - 0.4, isoEnd], [0, 0.95, 0.95, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 0;

  // Regla del manual: si es Banner V2 (franja inferior), los subtítulos esperan a que salga el banner
  const bloquearSubPorV2 = tipoBanner === 'v2' && tAv < bannerEndSeg;
  const subActivo =
    mostrarSubtitulos && !bloquearSubPorV2
      ? (subtitulos || []).find((s) => tAv >= s.inicio && tAv <= s.fin + 0.15)
      : null;

  const fOut = Math.max(0, frame - outroStart);
  const outroSlide = spring({ frame: fOut, fps, config: { damping: 16, stiffness: 110 } });
  const outroY = interpolate(outroSlide, [0, 1], [height, 0]);

  const filtroCss = resolverFiltroCss(filtroColor);

  return (
    <AbsoluteFill style={{ backgroundColor: '#001954', fontFamily: 'Poppins, Arial, sans-serif' }}>
      <style>{fontStyles}</style>

      {/* Música oficial de EDICIÓN BASE con ducking automático cuando habla la presentadora */}
      <Audio
        src={staticFile('musica-cursos.mp3')}
        volume={(f) => {
          const fadeIn = interpolate(f, [0, 30], [0, 1], { extrapolateRight: 'clamp' });
          const fadeOut = interpolate(f, [durationInFrames - 40, durationInFrames], [1, 0], {
            extrapolateLeft: 'clamp',
          });
          const duck = f >= avatarStart && f < avisoFinStart ? 0.09 : 0.22;
          return fadeIn * fadeOut * duck;
        }}
      />

      {/* 1. INTRO OFICIAL */}
      <Sequence from={0} durationInFrames={introFrames}>
        <AbsoluteFill style={{ opacity: introOpacity }}>
          <OffthreadVideo
            src={staticFile('fondo-3.mp4')}
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <AbsoluteFill
            style={{
              background: 'linear-gradient(135deg, rgba(0,25,84,0.72), rgba(0,75,141,0.58))',
              justifyContent: 'center',
              alignItems: 'center',
              padding: esVertical ? 56 : 90,
              textAlign: 'center',
            }}
          >
            <div style={{ transform: `scale(${0.86 + introScale * 0.14})` }}>
              <Img
                src={staticFile('logo-principal.png')}
                style={{
                  height: esVertical ? 180 : 210,
                  marginBottom: 26,
                  filter: 'drop-shadow(0 12px 24px rgba(0,0,0,0.35))',
                }}
              />
              <div
                style={{
                  fontSize: esVertical ? 20 : 22,
                  fontWeight: 700,
                  letterSpacing: 3,
                  color: '#00E5B0',
                  textTransform: 'uppercase',
                  marginBottom: 10,
                }}
              >
                {curso}
              </div>
              <h1
                style={{
                  margin: '0 0 14px',
                  fontSize: esVertical ? 44 : 56,
                  fontWeight: 800,
                  color: '#ffffff',
                  lineHeight: 1.15,
                  textShadow: '0 4px 18px rgba(0,0,0,0.4)',
                }}
              >
                {titulo}
              </h1>
              <div style={{ fontSize: esVertical ? 22 : 24, color: '#e2e8f0', fontWeight: 400 }}>{tagline}</div>
            </div>
          </AbsoluteFill>
        </AbsoluteFill>
      </Sequence>

      {/* 2. AVISO DE PROPIEDAD INTELECTUAL REAL (Inicio) */}
      {incluirAviso && (
        <Sequence from={avisoIniStart} durationInFrames={avisoIniFrames}>
          <AbsoluteFill>
            <OffthreadVideo
              src={staticFile('aviso-propiedad-intelectual.mp4')}
              volume={0.35}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </AbsoluteFill>
        </Sequence>
      )}

      {/* 3. CORTINILLA OFICIAL REAL */}
      <Sequence from={cortinillaStart} durationInFrames={cortinillaFrames}>
        <AbsoluteFill>
          <OffthreadVideo
            src={staticFile(cortinilla || 'cortinilla-2.mp4')}
            volume={0.45}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </AbsoluteFill>
      </Sequence>

      {/* 4. CONTENIDO PRINCIPAL (Avatar HeyGen o Fondo animado + Voz en off) */}
      <Sequence from={avatarStart} durationInFrames={avatarFrames}>
        <AbsoluteFill>
          {avatarVideo ? (
            <OffthreadVideo
              src={staticFile(avatarVideo)}
              volume={1}
              style={{ width: '100%', height: '100%', objectFit: 'cover', filter: filtroCss }}
            />
          ) : (
            <>
              <OffthreadVideo
                src={staticFile('fondo-2.mp4')}
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', filter: filtroCss }}
              />
              {audioSolo && <Audio src={staticFile(audioSolo)} volume={1} />}
            </>
          )}

          {/* Banner V1 (lateral izquierdo chevron) o Banner V2 (franja inferior centrada) */}
          {tAv >= bannerStartSeg && tAv <= bannerEndSeg && tipoBanner === 'v1' && (
            <div
              style={{
                position: 'absolute',
                top: esVertical ? 140 : 72,
                left: 0,
                transform: `translateX(${bannerX}px)`,
                opacity: bannerOut,
                background: 'linear-gradient(135deg, #00A3E0 0%, #0E7A4B 100%)',
                color: '#ffffff',
                padding: esVertical ? '18px 36px 18px 34px' : '20px 44px 20px 48px',
                clipPath: 'polygon(0 0, 94% 0, 100% 50%, 94% 100%, 0 100%)',
                boxShadow: '0 10px 30px rgba(0, 25, 84, 0.35)',
                maxWidth: esVertical ? 760 : 780,
              }}
            >
              <div style={{ fontSize: 15, fontWeight: 400, letterSpacing: 2, opacity: 0.92 }}>
                CÁPSULA DE APRENDIZAJE
              </div>
              <div style={{ fontSize: esVertical ? 26 : 30, fontWeight: 700, lineHeight: 1.2, marginTop: 4 }}>
                {titulo}
              </div>
            </div>
          )}

          {tAv >= bannerStartSeg && tAv <= bannerEndSeg && tipoBanner === 'v2' && (
            <div
              style={{
                position: 'absolute',
                bottom: esVertical ? 120 : 60,
                left: 90,
                right: 90,
                display: 'flex',
                justifyContent: 'center',
                opacity: bannerIn * bannerOut,
              }}
            >
              <div
                style={{
                  background: 'linear-gradient(90deg, #00A3E0 0%, #0E7A4B 100%)',
                  color: '#ffffff',
                  padding: '16px 42px',
                  borderRadius: 14,
                  textAlign: 'center',
                  boxShadow: '0 10px 28px rgba(0,25,84,0.35)',
                }}
              >
                <div style={{ fontSize: 15, fontWeight: 400, letterSpacing: 2, opacity: 0.92 }}>
                  ACADEMIA UNIDROGAS
                </div>
                <div style={{ fontSize: esVertical ? 26 : 30, fontWeight: 700, marginTop: 3 }}>
                  {titulo}
                </div>
              </div>
            </div>
          )}

          {/* Crédito de presentador (abajo izq., 1 sola vez) */}
          {creditoNombre && tAv >= 0.5 && tAv <= 4.1 && (
            <div
              style={{
                position: 'absolute',
                left: esVertical ? 44 : 60,
                bottom: esVertical ? 280 : 195,
                opacity: credIn * credOut,
                transform: `translateY(${interpolate(credIn, [0, 1], [24, 0])}px)`,
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                background: 'rgba(255, 255, 255, 0.96)',
                padding: '12px 24px 12px 14px',
                borderRadius: 60,
                boxShadow: '0 10px 28px rgba(0, 25, 84, 0.28)',
              }}
            >
              <Img
                src={staticFile('camila-foto.png')}
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid #00A3E0',
                }}
              />
              <div>
                <div style={{ fontSize: 23, fontWeight: 800, color: '#0f172a', lineHeight: 1.1 }}>
                  {creditoNombre}
                </div>
                <div
                  style={{
                    marginTop: 5,
                    background: 'linear-gradient(90deg, #00A3E0, #0E7A4B)',
                    color: '#ffffff',
                    fontSize: 15,
                    fontWeight: 700,
                    padding: '3px 12px',
                    borderRadius: 6,
                    display: 'inline-block',
                  }}
                >
                  {creditoCargo}
                </div>
              </div>
            </div>
          )}

          {/* Texto de paso clave */}
          {textoPaso && tAv >= pasoStart && tAv <= pasoEnd && (
            <div
              style={{
                position: 'absolute',
                top: esVertical ? 140 : 72,
                left: esVertical ? 44 : 60,
                opacity: pasoIn * pasoOut,
                transform: `translateY(${interpolate(pasoIn, [0, 1], [-18, 0])}px)`,
                background: 'rgba(255,255,255,0.96)',
                color: '#001954',
                padding: '16px 28px',
                borderRadius: 14,
                borderLeft: '8px solid #00A3E0',
                fontSize: esVertical ? 24 : 28,
                fontWeight: 700,
                boxShadow: '0 10px 26px rgba(0,25,84,0.25)',
                maxWidth: esVertical ? 820 : 880,
              }}
            >
              {textoPaso}
            </div>
          )}

          {/* Isotipo blanco oficial puntual en esquina superior derecha */}
          {isoOpacity > 0 && (
            <Img
              src={staticFile('logo-academia-blanco.png')}
              style={{
                position: 'absolute',
                top: 48,
                right: 56,
                height: 76,
                opacity: isoOpacity,
                filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.45))',
              }}
            />
          )}

          {/* Subtítulos oficiales: Poppins Regular sobre #001954 al 75% */}
          {subActivo && (
            <div
              style={{
                position: 'absolute',
                bottom: esVertical ? 110 : 54,
                left: esVertical ? 54 : 140,
                right: esVertical ? 54 : 140,
                display: 'flex',
                justifyContent: 'center',
              }}
            >
              <div
                style={{
                  backgroundColor: 'rgba(0, 25, 84, 0.75)',
                  color: '#ffffff',
                  fontFamily: 'Poppins, Arial, sans-serif',
                  fontWeight: 400,
                  fontSize: esVertical ? 30 : 34,
                  lineHeight: 1.35,
                  padding: '14px 32px',
                  borderRadius: 12,
                  textAlign: 'center',
                  boxShadow: '0 6px 20px rgba(0,0,0,0.32)',
                }}
              >
                {subActivo.texto}
              </div>
            </div>
          )}
        </AbsoluteFill>
      </Sequence>

      {/* 5. AVISO DE PROPIEDAD INTELECTUAL REAL (Cierre) */}
      {incluirAviso && (
        <Sequence from={avisoFinStart} durationInFrames={avisoFinFrames}>
          <AbsoluteFill>
            <OffthreadVideo
              src={staticFile('aviso-propiedad-intelectual.mp4')}
              volume={0.3}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </AbsoluteFill>
        </Sequence>
      )}

      {/* 6. OUTRO OFICIAL CON TRANSICIÓN VERTICAL SLIDE UP */}
      <Sequence from={outroStart} durationInFrames={outroFrames}>
        <AbsoluteFill style={{ transform: `translateY(${outroY}px)` }}>
          <OffthreadVideo
            src={staticFile('fondo-1.mp4')}
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <AbsoluteFill
            style={{
              background: 'rgba(0, 25, 84, 0.65)',
              justifyContent: 'center',
              alignItems: 'center',
              padding: 40,
            }}
          >
            <div
              style={{
                border: '4px solid #ffffff',
                borderRadius: 20,
                padding: esVertical ? '36px 46px' : '44px 86px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                background: 'rgba(0, 25, 84, 0.45)',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 24, color: '#00E5B0', fontWeight: 700, marginBottom: 14 }}>
                {tagline}
              </div>
              <div style={{ fontSize: esVertical ? 38 : 52, color: '#ffffff', fontWeight: 800, letterSpacing: 2 }}>
                ACADEMIA UNIDROGAS
              </div>
              <Img
                src={staticFile('logo-academia-blanco.png')}
                style={{ height: 92, marginTop: 24 }}
              />
            </div>
          </AbsoluteFill>
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
};
