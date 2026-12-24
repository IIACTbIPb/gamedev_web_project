import { Matrix4, Vector3 } from 'three';
import { worldMatrix } from './skeleton.mjs';

/** Меш в исходной позе: вершины в мировых координатах и кости, которые их держат. */
export const readBody = (document) => {
  const root = document.getRoot();
  const [skin] = root.listSkins();
  const [mesh] = root.listMeshes();
  const [primitive] = mesh.listPrimitives();
  const joints = skin.listJoints();
  const names = joints.map((joint) => joint.getName());
  const inverseBind = skin.getInverseBindMatrices();
  const binds = joints.map(worldMatrix);
  const skinning = binds.map((bind, i) =>
    bind.clone().multiply(new Matrix4().fromArray(inverseBind.getElement(i, []))),
  );
  const read = (name, i) => primitive.getAttribute(name).getElement(i, []);
  const count = primitive.getAttribute('POSITION').getCount();
  const vertices = Array.from({ length: count }, (_, i) => {
    const bones = read('JOINTS_0', i);
    const weights = read('WEIGHTS_0', i);
    const [source, sourceNormal] = [read('POSITION', i), read('NORMAL', i)];
    const position = new Vector3();
    const normal = new Vector3();
    bones.forEach((bone, k) => {
      if (weights[k] === 0) return;
      const matrix = skinning[bone];
      position.addScaledVector(new Vector3(...source).applyMatrix4(matrix), weights[k]);
      normal.addScaledVector(new Vector3(...sourceNormal).transformDirection(matrix), weights[k]);
    });
    return { position, normal: normal.normalize(), uv: read('TEXCOORD_0', i), bones, weights };
  });
  /** Доля веса, приходящаяся на кости с такими именами. */
  const weightOf = (vertex, pattern) =>
    vertex.bones.reduce((sum, b, k) => sum + (pattern.test(names[b]) ? vertex.weights[k] : 0), 0);
  const jointAt = (name) => new Vector3().setFromMatrixPosition(binds[names.indexOf(name)]);
  const indices = [...primitive.getIndices().getArray()];
  return { root, skin, mesh, primitive, names, binds, vertices, indices, weightOf, jointAt };
};

/** Куда и насколько сустав `b` выступает из прямой между `a` и `c`: колено — вперёд, локоть — назад. */
export const bulge = (a, b, c) => {
  const line = c.clone().sub(a).normalize();
  const arm = b.clone().sub(a);
  const offset = arm.addScaledVector(line, -arm.dot(line));
  return { direction: offset.clone().normalize(), length: offset.length() };
};
