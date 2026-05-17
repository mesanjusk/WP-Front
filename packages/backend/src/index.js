require('dotenv').config();
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const connectDB = require('./config/mongo');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const Users = require('./routes/Users');
const FlowRouter = require('./routes/Flow');
const WhatsAppCloud = require('./routes/WhatsAppCloud');

const app = express();

app.use(cors());
app.use(express.json({ limit: '25mb', verify: (req, _res, buf) => { req.rawBody = buf; } }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));
app.use(compression());

app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'MIS Core Backend', modules: ['auth', 'whatsapp', 'flows'] });
});

app.use('/api/users', Users);
app.use('/user', Users);
app.use('/api/whatsapp', WhatsAppCloud);
app.use('/api', FlowRouter);
app.use('/', FlowRouter);

app.use(notFound);
app.use(errorHandler);

(async () => {
  await connectDB();
  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () => {
    console.log(`🚀 MIS Core backend running on port ${port}`);
  });
})();
