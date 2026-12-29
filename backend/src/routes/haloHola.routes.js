import { Router } from 'express';
import {
  listHaloSpots,
  readHaloPlaceMedia,
  readHaloSpot,
  readNativeMedia,
  removeHaloPost,
  syncHaloPost
} from '../controllers/haloHola.controller.js';

const router = Router();

router.get('/spots', listHaloSpots);
router.get('/native-media/:imageId', readNativeMedia);
router.get('/spots/:id', readHaloSpot);
router.get('/places/:placeId', readHaloPlaceMedia);
router.post('/posts', syncHaloPost);
router.delete('/posts/:postId', removeHaloPost);

export default router;

