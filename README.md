# olx-cli

A command line tool for modifying attributes and content of Open Learning XML (OLX)

[![oclif](https://img.shields.io/badge/cli-oclif-brightgreen.svg)](https://oclif.io)
[![Version](https://img.shields.io/npm/v/@ibm-skills-network/olx-cli.svg)](https://npmjs.org/package/@ibm-skills-network/olx-cli)
[![Downloads/week](https://img.shields.io/npm/dw/@ibm-skills-network/olx-cli.svg)](https://npmjs.org/package/@ibm-skills-network/olx-cli)
[![License](https://img.shields.io/npm/l/@ibm-skills-network/olx-cli.svg)](https://github.com/ibm-skills-network/olx-cli/blob/master/package.json)

<!-- toc -->

- [olx-cli](#olx-cli)
- [Usage](#usage)
- [Commands](#commands)
<!-- tocstop -->

# Usage

<!-- usage -->

```sh-session
$ npm install -g @ibm-skills-network/olx-cli
$ olx-cli COMMAND
running command...
$ olx-cli (--version)
@ibm-skills-network/olx-cli/0.2.0 darwin-arm64 node-v24.21.0
$ olx-cli --help [COMMAND]
USAGE
  $ olx-cli COMMAND
...
```

<!-- usagestop -->

# Commands

<!-- commands -->

- [`olx-cli help [COMMAND]`](#olx-cli-help-command)
- [`olx-cli list-labs COURSEARCHIVEPATH`](#olx-cli-list-labs-coursearchivepath)
- [`olx-cli set-course COURSEARCHIVEPATH`](#olx-cli-set-course-coursearchivepath)

## `olx-cli help [COMMAND]`

Display help for olx-cli.

```
USAGE
  $ olx-cli help [COMMAND...] [-n]

ARGUMENTS
  [COMMAND...]  Command to show help for.

FLAGS
  -n, --nested-commands  Include all nested commands in the output.

DESCRIPTION
  Display help for olx-cli.
```

_See code: [@oclif/plugin-help](https://github.com/oclif/plugin-help/blob/6.3.0/src/commands/help.ts)_

## `olx-cli list-labs COURSEARCHIVEPATH`

Returns a list of all labs used in the course along with their tool types

```
USAGE
  $ olx-cli list-labs COURSEARCHIVEPATH

ARGUMENTS
  COURSEARCHIVEPATH  Path to OXL course archive

DESCRIPTION
  Returns a list of all labs used in the course along with their tool types

EXAMPLES
  $ oxl-cli list-labs archive.gz
```

_See code: [src/commands/list-labs.ts](https://github.com/ibm-skills-network/olx-cli/blob/v0.2.0/src/commands/list-labs.ts)_

## `olx-cli set-course COURSEARCHIVEPATH`

Set course attributes

```
USAGE
  $ olx-cli set-course COURSEARCHIVEPATH [--out <value>] [--name <value>] [--overview <value>]
    [--shortDescription <value>] [--startDate <value>] [--minPassingGrade <value>] [--graderMinCount <value>...]
    [--ltiPassport <value> --lti] [--policyXml <value>] [--courseCard <value>] [--certificate] [--addSignatory
    <value>...]

ARGUMENTS
  COURSEARCHIVEPATH  Path to OXL course archive

FLAGS
  --addSignatory=<value>...    Add a certificate signatory (format:
                               name="X",title="Y",organization="Z",signature="/path/to/file.png")
  --[no-]certificate           enable certificate
  --courseCard=<value>         path or url to course card image file. PNG, JPG.
  --graderMinCount=<value>...  set min_count on a GRADER entry (format: value=<non-negative integer>,grader=<0-based
                               index>). grader defaults to 0. Repeatable to target multiple graders, e.g.
                               --graderMinCount="value=3,grader=0"
  --lti                        enable lti_consumer module
  --ltiPassport=<value>        lti consumer key and secret pair, no speical character is allowed. e.g,
                               consumer_key:consumer_secret
  --minPassingGrade=<value>    minimum passing grade as an integer
  --name=<value>               course name
  --out=<value>                path to output archive
  --overview=<value>           course overview
  --policyXml=<value>          valid xml string to override course/<url_name>.xml
  --shortDescription=<value>   course short description
  --startDate=<value>          course start date

DESCRIPTION
  Set course attributes

  Update course attributes of an existing course archive.


EXAMPLES
  $ oxl-cli set-course archive.gz --name "New Course Name"

  $ olx-cli set-course archive.gz --graderMinCount="value=1,grader=0"
```

_See code: [src/commands/set-course.ts](https://github.com/ibm-skills-network/olx-cli/blob/v0.2.0/src/commands/set-course.ts)_

<!-- commandsstop -->
