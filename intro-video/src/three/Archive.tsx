import { useMemo } from 'react';
import * as THREE from 'three';
import type { Assets } from '../assets';
import { folderOpen, itemState, ITEMS, THREADS, type Item } from '../plan';
import { prog } from '../util';
import { HIT } from '../timing';

const SIZE = {
  folder: [1.3, 1.02] as const,
  polaroid: [0.62, 0.746] as const,
  doc: [0.78, 1.0] as const,
};
const plane = new THREE.PlaneGeometry(1, 1);

const paper = (map: THREE.Texture, alpha = false) =>
  new THREE.MeshStandardMaterial({ map, roughness: 0.86, metalness: 0, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 });

function useMaterials(assets: Assets) {
  return useMemo(() => {
    const tex = (it: Item) => {
      if (it.kind === 'folder') return assets.folders[it.tex % assets.folders.length];
      if (it.kind === 'polaroid') return assets.polaroids[it.hero ? 0 : it.tex % assets.polaroids.length];
      return assets.docs[it.tex % assets.docs.length];
    };
    return {
      items: ITEMS.map((it) => paper(tex(it), it.kind === 'doc')),
      folderIn: paper(assets.folderIn),
      coverBack: new THREE.MeshStandardMaterial({ map: assets.folderIn, roughness: 0.9, transparent: true, alphaTest: 0.5 }),
      coverFront: new THREE.MeshStandardMaterial({ map: assets.folders[0], roughness: 0.86, transparent: true, alphaTest: 0.5 }),
      heroDoc: paper(assets.docs[2], true),
      heroPhoto: paper(assets.polaroids[1]),
      thread: new THREE.MeshBasicMaterial({ color: new THREE.Color('#c8102e').multiplyScalar(1.5), transparent: true, toneMapped: false }),
    };
  }, [assets]);
}

function HeroFolder({ mats, mat, opacity, f }: { mats: ReturnType<typeof useMaterials>; mat: THREE.Material; opacity: number; f: number }) {
  const [w, h] = SIZE.folder;
  const open = folderOpen(f);
  mats.folderIn.opacity = mats.coverFront.opacity = mats.coverBack.opacity = mats.heroDoc.opacity = mats.heroPhoto.opacity = opacity;
  return (
    <>
      {/* inside: back board, a report and a photo clipped on */}
      <mesh geometry={plane} material={mats.folderIn} scale={[w, h, 1]} position={[0, 0, -0.012]} />
      <mesh geometry={plane} material={mats.heroDoc} scale={[0.62, 0.8, 1]} position={[0.2, -0.04, -0.004]} rotation={[0, 0, 0.03]} />
      <mesh geometry={plane} material={mats.heroPhoto} scale={[0.4, 0.48, 1]} position={[-0.26, 0.12, 0.002]} rotation={[0, 0, -0.08]} />
      {/* cover: hinged on its left edge */}
      <group position={[-w / 2, 0, 0.008]} rotation={[0, -open * 1.95, 0]}>
        <mesh geometry={plane} material={mats.coverFront} scale={[w, h, 1]} position={[w / 2, 0, 0]} />
        <mesh geometry={plane} material={mats.coverBack} scale={[w, h, 1]} position={[w / 2, 0, -0.002]} rotation={[0, Math.PI, 0]} />
      </group>
    </>
  );
}

function Thread({ a, b, start, f, mat, lift = 0.32 }: { a: THREE.Vector3; b: THREE.Vector3; start: number; f: number; mat: THREE.Material; lift?: number }) {
  const geo = useMemo(() => {
    const p0 = a.clone().add(new THREE.Vector3(0, lift, lift > 0.5 ? -0.06 : 0.03));
    const p2 = b.clone().add(new THREE.Vector3(0, 0.32, 0.03));
    const mid = p0.clone().lerp(p2, 0.5).add(new THREE.Vector3(0, -0.25 - p0.distanceTo(p2) * 0.06, 0));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, mid, p2]), 120, 0.0045, 5, false);
  }, [a, b]);
  const p = prog(f, start, start + 30);
  if (p <= 0) return null;
  geo.setDrawRange(0, Math.floor(p * 120) * 5 * 6);
  return <mesh geometry={geo} material={mat} renderOrder={2} />;
}

export function Archive({ assets, f }: { assets: Assets; f: number }) {
  const mats = useMaterials(assets);
  let fade = 1;
  return (
    <group>
      {ITEMS.map((it, i) => {
        const s = itemState(it, f);
        const [w, h] = SIZE[it.kind];
        const mat = mats.items[i];
        mat.opacity = s.opacity;
        fade = Math.min(fade, s.opacity);
        if (s.opacity <= 0.001) return null;
        return (
          <group key={i} position={s.pos} rotation={s.rot} scale={it.scale}>
            {it.hero === 'folder' ? <HeroFolder mats={mats} mat={mat} opacity={s.opacity} f={f} /> : <mesh geometry={plane} material={mat} scale={[w, h, 1]} />}
          </group>
        );
      })}
      {(() => {
        // threads snap away first when the archive falls
        mats.thread.opacity = Math.min(fade, 1 - prog(f, HIT.fall, HIT.fall + 4));
        return THREADS.map((t, i) => <Thread key={i} a={ITEMS[t.a].pos} b={ITEMS[t.b].pos} start={t.start} f={f} mat={mats.thread} lift={ITEMS[t.a].hero ? 0.72 : 0.32} />);
      })()}
    </group>
  );
}
