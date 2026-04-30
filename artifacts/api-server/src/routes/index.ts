import { Router, type IRouter } from "express";
import healthRouter from "./health";
import savegameRouter from "./savegame";
import assetsRouter from "./assets";
import { accountsRouter } from "./accounts";
import { charactersRouter } from "./characters";
import { prefabsRouter } from "./prefabs";
import { spawnRulesRouter } from "./spawnRules";

const router: IRouter = Router();

router.use(healthRouter);
router.use(savegameRouter);
router.use(assetsRouter);
router.use("/accounts", accountsRouter);
router.use("/characters", charactersRouter);
router.use("/prefabs", prefabsRouter);
router.use("/spawn-rules", spawnRulesRouter);

export default router;
