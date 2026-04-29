import { Router, type IRouter } from "express";
import healthRouter from "./health";
import savegameRouter from "./savegame";
import assetsRouter from "./assets";

const router: IRouter = Router();

router.use(healthRouter);
router.use(savegameRouter);
router.use(assetsRouter);

export default router;
