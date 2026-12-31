// 3D 케이스·인클로저 설계용 바이너리 STL (1:1 mm, Z-up) 내보내기
import * as THREE from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { Project } from '../types';
import { mountingHoles } from './features';
import { buildPart3D, createRoundedBoardShape, createSharedMaterials, PCB_THICKNESS, ResourceBag } from './pcb3dModels';
import { saveFile } from './platform';

/** PCB 기판 + 모든 3D 부품 모델을 1:1 mm Z-up 바이너리 STL로 변환 */
export function buildBoardStl(project: Project): Uint8Array {
  const bag = new ResourceBag();
  try {
    const M = createSharedMaterials(bag);
    const { width: bw, height: bh } = project.board;
    const holes = mountingHoles(project);

    const root = new THREE.Group();

    // FR-4 기판 본체 (M3 나사 구멍 관통)
    const shape = createRoundedBoardShape(bw, bh, 1.0, holes);
    const coreGeo = bag.geo(
      new THREE.ExtrudeGeometry(shape, { depth: PCB_THICKNESS, bevelEnabled: false, curveSegments: 20 }),
    );
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, PCB_THICKNESS / 2, 0);
    const coreMat = bag.mat(new THREE.MeshBasicMaterial());
    root.add(new THREE.Mesh(coreGeo, coreMat));

    // 부품 3D 모델 배치 (Three.js 씬 좌표와 동일)
    for (const part of project.parts) {
      const model = buildPart3D(part, bag, M);
      model.position.set(part.x - bw / 2, PCB_THICKNESS / 2, part.y - bh / 2);
      model.rotation.y = (-part.rot * Math.PI) / 180;
      root.add(model);
    }

    // CAD/슬라이서 표준 Z-up(기판 XY 평면, 부품 +Z 방향)으로 회전
    root.rotation.x = Math.PI / 2;
    root.updateMatrixWorld(true);

    const exporter = new STLExporter();
    const res = exporter.parse(root, { binary: true });
    const dv = res instanceof DataView ? res : new DataView(new TextEncoder().encode(String(res)).buffer);
    return new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength));
  } finally {
    bag.dispose();
  }
}

/** 3D STL 파일 다운로드 / 저장 */
export async function exportProjectStl(project: Project, fileName: string): Promise<void> {
  const bytes = buildBoardStl(project);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await saveFile(new Blob([copy], { type: 'model/stl' }), fileName);
}
