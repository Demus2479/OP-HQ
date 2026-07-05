import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storageRouter from "./storage";
import clientsRouter from "./clients";
import stagesRouter from "./stages";
import itemsRouter from "./items";
import subtasksRouter from "./subtasks";
import commentsRouter from "./comments";
import appointmentsRouter from "./appointments";
import invoicesRouter from "./invoices";
import servicesRouter from "./services";
import activityRouter from "./activity";
import dashboardRouter from "./dashboard";
import teamRouter from "./team";
import settingsRouter from "./settings";
import boardColumnsRouter from "./board-columns";
import quotesRouter from "./quotes";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use(clientsRouter);
router.use(stagesRouter);
router.use(itemsRouter);
router.use(subtasksRouter);
router.use(commentsRouter);
router.use(appointmentsRouter);
router.use(invoicesRouter);
router.use(servicesRouter);
router.use(activityRouter);
router.use(dashboardRouter);
router.use(teamRouter);
router.use(settingsRouter);
router.use(boardColumnsRouter);
router.use(quotesRouter);

export default router;
