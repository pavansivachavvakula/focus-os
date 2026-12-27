import type { CustomRoadmap, RoadmapNodeStatus } from '../types';

export interface RoadmapTopic {
  id: string;
  label: string;
}

export type RoadmapTopicRow = RoadmapTopic[];

export interface RoadmapBranchGroup {
  title?: string;
  boxed?: boolean;
  rows: RoadmapTopicRow[];
}

export interface RoadmapMilestone {
  id: string;
  title: string;
  phase?: string;
  badge?: string;
  left?: RoadmapBranchGroup;
  right?: RoadmapBranchGroup;
}

export interface RoadmapDefinition {
  id: string;
  title: string;
  subtitle: string;
  builtIn: boolean;
  related?: string[];
  milestones: RoadmapMilestone[];
}

export interface RoadmapStats {
  total: number;
  done: number;
  learning: number;
  skipped: number;
  percent: number;
}

export const CLOUD_COMPUTING_ROADMAP: RoadmapDefinition = {
  id: 'cloud-computing',
  title: 'Cloud Computing',
  subtitle: 'Step-by-step path from fundamentals to production cloud architecture',
  builtIn: true,
  related: ['Network Engineer', 'DevOps', 'Terraform', 'Docker', 'Kubernetes'],
  milestones: [
    // Phase: Cloud Computing
    {
      id: 'cc-intro',
      title: 'Introduction',
      phase: 'Cloud Computing',
      left: {
        title: 'Pre-requisites',
        boxed: true,
        rows: [
          [{ id: 'cc-pre-python', label: 'Python' }],
          [{ id: 'cc-pre-linux', label: 'Linux' }],
          [{ id: 'cc-pre-shell', label: 'Shell / Bash' }],
          [{ id: 'cc-pre-vcs', label: 'Version Control' }],
          [{ id: 'cc-pre-net', label: 'Networking Basics' }],
          [{ id: 'cc-pre-sec', label: 'Cybersecurity Basics' }],
        ],
      },
      right: {
        title: 'Basic Terminology',
        boxed: true,
        rows: [
          [{ id: 'cc-term-dist', label: 'Distributed Systems' }],
          [{ id: 'cc-term-onprem', label: 'Cloud vs On-Premises' }],
          [{ id: 'cc-term-region', label: 'Region, Availability Zone' }],
          [
            { id: 'cc-term-instance', label: 'Instance' },
            { id: 'cc-term-cluster', label: 'Cluster' },
          ],
          [{ id: 'cc-term-workload', label: 'Workload' }],
          [{ id: 'cc-term-multitenant', label: 'Multi-Tenancy' }],
          [{ id: 'cc-term-elasticity', label: 'Elasticity' }],
          [{ id: 'cc-term-scalability', label: 'Scalability' }],
          [{ id: 'cc-term-provisioning', label: 'Provisioning' }],
          [{ id: 'cc-term-latency', label: 'Latency & Throughput' }],
          [
            { id: 'cc-term-endpoint', label: 'Endpoint' },
            { id: 'cc-term-sla', label: 'SLA' },
          ],
        ],
      },
    },

    // Phase: Cloud Models
    {
      id: 'cc-deploy-models',
      title: 'Cloud Deployment Models',
      phase: 'Cloud Models',
      left: {
        rows: [
          [{ id: 'cc-dep-public', label: 'Public Cloud' }],
          [{ id: 'cc-dep-private', label: 'Private Cloud' }],
          [{ id: 'cc-dep-hybrid', label: 'Hybrid Cloud' }],
          [{ id: 'cc-dep-multi', label: 'Multi-Cloud' }],
        ],
      },
    },
    {
      id: 'cc-service-models',
      title: 'Cloud Service Models',
      right: {
        rows: [
          [
            { id: 'cc-srv-saas', label: 'SaaS' },
            { id: 'cc-srv-daas', label: 'DaaS' },
            { id: 'cc-srv-iaas', label: 'IaaS' },
          ],
          [
            { id: 'cc-srv-paas', label: 'PaaS' },
            { id: 'cc-srv-faas', label: 'FaaS' },
          ],
        ],
      },
    },
    {
      id: 'cc-providers',
      title: 'Provider Landscape',
      left: {
        rows: [
          [{ id: 'cc-prov-regional', label: 'Regional Cloud' }],
          [{ id: 'cc-prov-dev', label: 'Developer-Focused' }],
          [{ id: 'cc-prov-k8s', label: 'Managed Kubernetes' }],
          [{ id: 'cc-prov-lockin', label: 'Provider Lock-In' }],
        ],
      },
      right: {
        rows: [
          [{ id: 'cc-prov-hyper', label: 'Hyperscalers' }],
          [
            { id: 'cc-prov-aws', label: 'AWS' },
            { id: 'cc-prov-gcp', label: 'GCP' },
            { id: 'cc-prov-azure', label: 'Azure' },
          ],
        ],
      },
    },

    // Phase: Cloud Infrastructure
    {
      id: 'cc-datacenters',
      title: 'Data Centers',
      phase: 'Cloud Infrastructure',
      right: {
        rows: [
          [{ id: 'cc-dc-topo', label: 'Network Topology' }],
          [{ id: 'cc-dc-upstream', label: 'Upstream Connectivity' }],
          [{ id: 'cc-dc-racks', label: 'Racks, Pods, & Aisles' }],
          [{ id: 'cc-dc-power', label: 'Power & Cooling' }],
          [{ id: 'cc-dc-lightsout', label: 'Lights-Out Operations' }],
        ],
      },
    },
    {
      id: 'cc-vms',
      title: 'Virtual Machines',
      left: {
        rows: [
          [{ id: 'cc-vm-hypervisors', label: 'Hypervisors' }],
          [{ id: 'cc-vm-migration', label: 'VM Migration, Live Migration' }],
        ],
      },
    },
    {
      id: 'cc-containers',
      title: 'Containers',
      right: {
        rows: [
          [{ id: 'cc-ctr-docker', label: 'Docker' }],
          [{ id: 'cc-ctr-compare', label: 'VMs vs Containers' }],
        ],
      },
    },
    {
      id: 'cc-databases',
      title: 'Databases',
      left: {
        rows: [
          [{ id: 'cc-db-rdbms', label: 'Managed Relational DBs' }],
          [{ id: 'cc-db-nosql', label: 'NoSQL Databases' }],
        ],
      },
    },
    {
      id: 'cc-instances',
      title: 'Instance Types',
      left: {
        rows: [
          [{ id: 'cc-inst-vm', label: 'Virtual Machine Instances' }],
          [{ id: 'cc-inst-bare', label: 'Bare Metal Cloud' }],
        ],
      },
    },
    {
      id: 'cc-scaling',
      title: 'Scaling',
      right: {
        rows: [
          [{ id: 'cc-scale-auto', label: 'Auto Scaling' }],
          [{ id: 'cc-scale-spot', label: 'Spot & Reserved Instances' }],
        ],
      },
    },

    // Phase: Cloud Networking
    {
      id: 'cc-core-net',
      title: 'Core Networking',
      phase: 'Cloud Networking',
      badge: 'Network Engineering',
      left: {
        rows: [
          [{ id: 'cc-net-vpc', label: 'Virtual Private Cloud' }],
          [{ id: 'cc-net-subnets', label: 'Subnets & Routing' }],
          [{ id: 'cc-net-nat', label: 'NAT & IP Management' }],
          [
            { id: 'cc-net-vlan', label: 'VLANs & VXLAN' },
            { id: 'cc-net-sdn', label: 'SDN' },
          ],
          [{ id: 'cc-net-vpn', label: 'VPN & Direct Connect' }],
        ],
      },
      right: {
        rows: [
          [{ id: 'cc-net-dns', label: 'DNS in the Cloud' }],
          [{ id: 'cc-net-lb', label: 'Load Balancers' }],
          [{ id: 'cc-net-fw', label: 'Firewalls & Security Groups' }],
        ],
      },
    },
    {
      id: 'cc-traffic',
      title: 'Traffic Management',
      right: {
        rows: [[{ id: 'cc-traf-cdn', label: 'CDN & Edge Caching' }]],
      },
    },

    // Phase: Cloud Storage
    {
      id: 'cc-storage-types',
      title: 'Storage Types',
      phase: 'Cloud Storage',
      right: {
        rows: [
          [{ id: 'cc-stor-object', label: 'Object Storage' }],
          [{ id: 'cc-stor-block', label: 'Block Storage' }],
          [{ id: 'cc-stor-file', label: 'File Storage' }],
          [{ id: 'cc-stor-nas', label: 'NAS and SAN' }],
        ],
      },
    },
    {
      id: 'cc-data-lifecycle',
      title: 'Data Lifecycle',
      left: {
        rows: [
          [{ id: 'cc-life-tier', label: 'Storage Classes & Tiering' }],
          [{ id: 'cc-life-archive', label: 'Data Archiving' }],
          [{ id: 'cc-life-retention', label: 'Retention & Compliance' }],
        ],
      },
    },

    // Phase: Cloud-Native Paradigms
    {
      id: 'cc-serverless',
      title: 'Serverless Computing',
      phase: 'Cloud-Native Paradigms',
      left: {
        rows: [
          [{ id: 'cc-svl-stateless', label: 'Stateless Functions' }],
          [{ id: 'cc-svl-eda', label: 'Event-Driven Architecture' }],
          [{ id: 'cc-svl-platforms', label: 'Serverless Platforms' }],
          [{ id: 'cc-svl-tradeoffs', label: 'Trade-offs of Serverless' }],
        ],
      },
    },
    {
      id: 'cc-microservices',
      title: 'Microservices',
      right: {
        rows: [
          [{ id: 'cc-ms-mono', label: 'Monolithic vs Microservices' }],
          [{ id: 'cc-ms-comm', label: 'Microservices Communication' }],
          [{ id: 'cc-ms-mesh', label: 'Service Mesh' }],
        ],
      },
    },
    {
      id: 'cc-edge',
      title: 'Edge Computing',
      left: {
        rows: [[{ id: 'cc-edge-vs', label: 'Edge vs Cloud' }]],
      },
    },
    {
      id: 'cc-aiml',
      title: 'AI/ML Services',
    },

    // Phase: DevOps & Automation
    {
      id: 'cc-iac',
      title: 'Infrastructure as Code',
      phase: 'DevOps & Automation',
      right: {
        rows: [
          [{ id: 'cc-iac-tf', label: 'Terraform' }],
          [{ id: 'cc-iac-cfg', label: 'Configuration Management' }],
          [{ id: 'cc-iac-levels', label: 'Levels of Automation' }],
        ],
      },
    },
    {
      id: 'cc-orchestration',
      title: 'Container Orchestration',
      left: {
        rows: [
          [{ id: 'cc-orch-k8s', label: 'Kubernetes' }],
          [{ id: 'cc-orch-gitops', label: 'GitOps' }],
        ],
      },
    },
    {
      id: 'cc-cicd',
      title: 'CI/CD',
      right: {
        rows: [
          [{ id: 'cc-cicd-pipe', label: 'CI/CD Pipelines' }],
          [{ id: 'cc-cicd-reg', label: 'Artifact Registries' }],
          [{ id: 'cc-cicd-deploy', label: 'Deployment Strategies' }],
        ],
      },
    },

    // Phase: Security & Identity
    {
      id: 'cc-access',
      title: 'Access Control',
      phase: 'Security & Identity',
      left: {
        rows: [
          [{ id: 'cc-sec-shared', label: 'Shared Responsibility Model' }],
          [
            { id: 'cc-sec-iam', label: 'IAM' },
            { id: 'cc-sec-rbac', label: 'RBAC' },
          ],
        ],
      },
      right: {
        rows: [[{ id: 'cc-sec-zt', label: 'Zero Trust' }]],
      },
    },
    {
      id: 'cc-data-protection',
      title: 'Data Protection',
      right: {
        rows: [
          [{ id: 'cc-dp-enc', label: 'Encryption' }],
          [{ id: 'cc-dp-secrets', label: 'Secrets Management' }],
          [{ id: 'cc-dp-privacy', label: 'Privacy & Compliance' }],
        ],
      },
    },

    // Phase: Cost Management
    {
      id: 'cc-pricing',
      title: 'Pricing Models',
      phase: 'Cost Management',
      left: {
        rows: [
          [{ id: 'cc-cost-monitor', label: 'Cost Monitoring and Budgets' }],
          [{ id: 'cc-cost-opt', label: 'Resource Optimization' }],
          [{ id: 'cc-cost-finops', label: 'FinOps' }],
        ],
      },
    },
  ],
};

export const BUILT_IN_ROADMAPS: ReadonlyArray<RoadmapDefinition> = [CLOUD_COMPUTING_ROADMAP];

export function toRoadmapDefinition(custom: CustomRoadmap): RoadmapDefinition {
  return {
    id: custom.id,
    title: custom.title,
    subtitle: custom.subtitle ?? 'Custom learning path',
    builtIn: false,
    milestones: custom.milestones.map((m) => {
      const milestone: RoadmapMilestone = {
        id: m.id,
        title: m.title,
      };
      if (m.phase) milestone.phase = m.phase;
      if (m.left.length > 0) {
        milestone.left = { rows: m.left.map((t) => [{ id: t.id, label: t.label }]) };
      }
      if (m.right.length > 0) {
        milestone.right = { rows: m.right.map((t) => [{ id: t.id, label: t.label }]) };
      }
      return milestone;
    }),
  };
}

export function getRoadmapNodeIds(roadmap: RoadmapDefinition): string[] {
  const ids: string[] = [];
  for (const m of roadmap.milestones) {
    ids.push(m.id);
    if (m.left) {
      for (const row of m.left.rows) {
        for (const topic of row) ids.push(topic.id);
      }
    }
    if (m.right) {
      for (const row of m.right.rows) {
        for (const topic of row) ids.push(topic.id);
      }
    }
  }
  return ids;
}

export function computeRoadmapStats(
  roadmap: RoadmapDefinition,
  progress: Record<string, RoadmapNodeStatus>
): RoadmapStats {
  const ids = getRoadmapNodeIds(roadmap);
  let done = 0;
  let learning = 0;
  let skipped = 0;
  for (const id of ids) {
    const status = progress[id];
    if (status === 'done') done++;
    else if (status === 'learning') learning++;
    else if (status === 'skip') skipped++;
  }
  const total = ids.length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return { total, done, learning, skipped, percent };
}
