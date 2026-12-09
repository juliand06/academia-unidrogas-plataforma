import React from 'react';
import { Composition } from 'remotion';
import { CapsulaUnidrogas, CapsulaProps } from './CapsulaUnidrogas';

const defaultProps: CapsulaProps = {
  titulo: 'Atención en mostrador · Academia Unidrogas',
  curso: 'Atención al cliente',
  tagline: 'Aprender para crecer',
  creditoNombre: 'Camila',
  creditoCargo: 'Aprendizaje y Desarrollo',
  textoPaso: '1. Saludo cordial y escucha activa',
  avatarVideo: 'camila-heygen.mp4',
  audioSolo: '',
  duracionAvatarSeg: 8.6,
  incluirAviso: true,
  cortinilla: 'cortinilla-2.mp4',
  tipoBanner: 'v1',
  retrasoBannerSeg: 0.3,
  filtroColor: 'ninguno',
  mostrarSubtitulos: true,
  subtitulos: [
    { inicio: 0, fin: 3.96, texto: 'Hola, bienvenido a Academia Unidrogas. Recibe siempre al cliente' },
    { inicio: 4.0, fin: 7.17, texto: 'con saludo cordial, escucha activa y entrega segura de' },
    { inicio: 7.22, fin: 8.36, texto: 'cada medicamento.' },
  ],
};

const calcularFrames = (props: CapsulaProps) => {
  const fps = 30;
  const durAvatar = Math.max(4, Number(props.duracionAvatarSeg) || 8.6);
  const avisoIni = props.incluirAviso ? 3.0 : 0;
  const avisoFin = props.incluirAviso ? 2.5 : 0;
  const totalSeg = 2.8 + avisoIni + 2.2 + durAvatar + avisoFin + 2.8;
  return { durationInFrames: Math.ceil(totalSeg * fps) };
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="CapsulaUnidrogas"
        component={CapsulaUnidrogas}
        durationInFrames={583}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={defaultProps}
        calculateMetadata={({ props }) => calcularFrames(props)}
      />
      <Composition
        id="CapsulaUnidrogasVertical"
        component={CapsulaUnidrogas}
        durationInFrames={583}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={defaultProps}
        calculateMetadata={({ props }) => calcularFrames(props)}
      />
    </>
  );
};
