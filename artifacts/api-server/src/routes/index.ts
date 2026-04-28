import { Router, type IRouter } from "express";
import healthRouter from "./health";
import savegameRouter from "./savegame";

const router: IRouter = Router();

router.use(healthRouter);
router.use(savegameRouter);

export default router;
