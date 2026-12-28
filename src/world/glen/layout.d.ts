export function inValley(x: number, z: number): boolean;
export function valleyHeight(x: number, z: number): number;
export function valleyStone(x: number, z: number): number;
/** Is there a building of Elder Glen on this spot? */
export function indoors(x: number, z: number): boolean;
export function valleyRoad(x: number, z: number): number;
export function valleyRiver(z: number): number;
export const valleyRoutes: [number, number][][];
export function blendHeight(x: number, z: number, otherwise: (x: number, z: number) => number): number;
