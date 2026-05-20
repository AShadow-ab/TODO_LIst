'use strict';

const router = require('express').Router();
const ctrl = require('../controllers/task.controller');
const { protect } = require('../middleware/auth.middleware');
const { validateCreateTask, validateUpdateTask } = require('../middleware/validate.middleware');

router.use(protect); // all task routes require authentication

router.route('/')
  .get(ctrl.listTasks)
  .post(validateCreateTask, ctrl.createTask);

router.route('/:id')
  .get(ctrl.getTask)
  .patch(validateUpdateTask, ctrl.updateTask)
  .delete(ctrl.deleteTask);

router.patch('/:id/restore', ctrl.restoreTask);

module.exports = router;
