from . import chalk, dispatch, ops, redpen, scout, stacks, wrench

AGENTS = {
    "ops": ops.run,
    "scout": scout.run,
    "chalk": chalk.run,
    "stacks": stacks.run,
    "redpen": redpen.run,
    "wrench": wrench.run,
}
