const message = require('husky').default();
if (message) {
  console.error(message);
  if (process.env.HUSKY !== '0') process.exitCode = 1;
}
