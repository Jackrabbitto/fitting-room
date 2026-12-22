/*
 * The ruler's one known length.
 *
 * ISO 5775 fixes the 700c bead seat diameter at 622 mm. The rim edge you can see, where tyre
 * meets rim, sits one flange height outside it. The 6 mm flange height is a starting assumption:
 * milestone M1 checks it against maker rim drawings, and every millimetre the app reads scales
 * with it. A 650b wheel needs its own value.
 */
export const BEAD_SEAT_RADIUS_MM = 311;
export const FLANGE_HEIGHT_MM = 6;
export const RIM_EDGE_RADIUS_MM = BEAD_SEAT_RADIUS_MM + FLANGE_HEIGHT_MM;

/** Share of the rim-edge radius around the hub that the morph never touches. */
export const HUB_ZONE = 0.4;
